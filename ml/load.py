"""Read every source in data/sources.json and write shared tables without personal columns. Keep only the
allowed columns, mark Tirana flats by position, and replace listing ids with our own flat_id. The same
listing in two sources gets the same flat_id. A file of one city does not name it, so data/sources.json
does. Also cut places, roads, water and parks around Tirana from
OpenStreetMap.

Input: the original files in downloads/, including the map in downloads/osm/.
Output: listings.parquet, calendar.parquet and manifest.json in data/raw/, places in data/map/, three map
layers in web/public/map/, and the id link in downloads/id_map.parquet.
"""

import hashlib
import json
import secrets
from pathlib import Path

import geopandas as gpd
import pandas as pd
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq
import shapely

SOURCES = Path("data/sources.json")
LISTINGS = Path("data/raw/listings.parquet")
CALENDAR = Path("data/raw/calendar.parquet")
MANIFEST = Path("data/raw/manifest.json")
ID_MAP = Path("downloads/id_map.parquet")

# The allowed columns besides listing_id. No other column of a source is ever read.
COLUMNS = {
    "listing_type": pa.string(),
    "room_type": pa.string(),
    "country": pa.string(),
    "city": pa.string(),
    "latitude": pa.float64(),
    "longitude": pa.float64(),
    "guests": pa.int64(),
    "bedrooms": pa.int64(),
    "beds": pa.int64(),
    "baths": pa.float64(),
    "amenities": pa.string(),
    "instant_book": pa.bool_(),
    "professional_management": pa.bool_(),
    "min_nights": pa.int64(),
    "exact_location": pa.bool_(),
    "currency": pa.string(),
    "cleaning_fee": pa.float64(),
    "num_reviews": pa.int64(),
    "ttm_revenue": pa.float64(),
    "ttm_revenue_native": pa.float64(),
    "ttm_avg_rate": pa.float64(),
    "ttm_avg_rate_native": pa.float64(),
    "ttm_occupancy": pa.float64(),
    "ttm_adjusted_occupancy": pa.float64(),
    "ttm_avg_length_of_stay": pa.float64(),
    "ttm_reserved_days": pa.int64(),
    "ttm_blocked_days": pa.int64(),
    "ttm_available_days": pa.int64(),
    "ttm_total_days": pa.int64(),
}
SCHEMA = pa.schema(
    [("flat_id", pa.string()), ("source", pa.string()), ("is_tirana", pa.bool_()), *COLUMNS.items()]
)

# The columns all calendar files share, besides listing_id and date. No other column of a calendar is ever
# read, and every source must have all of them. Task 7 still has to check what they mean and their units.
CALENDAR_COLUMNS = {
    "vacant_days": pa.int32(),
    "reserved_days": pa.int32(),
    "occupancy": pa.float64(),
    "revenue": pa.float64(),
    "rate_avg": pa.float64(),
    "booked_rate_avg": pa.float64(),
    "booking_lead_time_avg": pa.int32(),
    "length_of_stay_avg": pa.int32(),
    "min_nights_avg": pa.int32(),
    "native_booked_rate_avg": pa.float64(),
    "native_rate_avg": pa.float64(),
    "native_revenue": pa.float64(),
}
CALENDAR_SCHEMA = pa.schema(
    [("flat_id", pa.string()), ("source", pa.string()), ("month", pa.date32()), *CALENDAR_COLUMNS.items()]
)

TIRANA_LATITUDE = (41.27, 41.38)
TIRANA_LONGITUDE = (19.72, 19.90)

# The map. Layer and class names are those of Geofabrik's GeoPackage.
MAP_FILE = "downloads/osm/*.gpkg"
PLACES = Path("data/map/places.parquet")
MAP_LAYERS = Path("web/public/map")
DEGREES = "EPSG:4326"
METRES = "EPSG:32634"  # everything is measured and simplified in this
MARGIN_METRES = 1000
SIMPLIFY_METRES = 3
SAME_PLACE_METRES = 10
COPY_METRES = 1
MAP_BYTES = 3_000_000

PLACE_LAYERS = ("gis_osm_pois_free", "gis_osm_pois_a_free", "gis_osm_transport_free")
PLACE_TYPES = {
    "cafe": "cafe",
    "restaurant": "restaurant",
    "bar": "bar or nightclub",
    "pub": "bar or nightclub",
    "nightclub": "bar or nightclub",
    "biergarten": "bar or nightclub",
    "bus_stop": "bus stop",
    "park": "park",
    "attraction": "tourist sight",
    "museum": "tourist sight",
    "monument": "tourist sight",
    "castle": "tourist sight",
    "ruins": "tourist sight",
    "archaeological": "tourist sight",
    "viewpoint": "tourist sight",
    "zoo": "tourist sight",
    "theme_park": "tourist sight",
}
PLACE_SCHEMA = pa.schema([("type", pa.string()), ("latitude", pa.float64()), ("longitude", pa.float64())])

# Per GeoJSON file, the layers it is made of and the classes taken from each. None takes every class.
GEOJSON_LAYERS = {
    "roads": {"gis_osm_roads_free": None},
    "water": {"gis_osm_water_a_free": None, "gis_osm_waterways_free": None},
    "parks": {"gis_osm_landuse_a_free": ("park",)},
}
# The road types that may be dropped to keep a file small, smallest first.
ROAD_DROP_ORDER = (
    "track_grade5",
    "track_grade4",
    "track_grade3",
    "track_grade2",
    "track_grade1",
    "track",
    "path",
    "bridleway",
    "steps",
    "footway",
    "cycleway",
    "service",
    "pedestrian",
    "living_street",
    "residential",
    "unclassified",
)


def source_file(root: Path, source: dict, kind: str) -> Path:
    """The one file of a source that holds its listings or its calendar."""
    files = sorted((root / source["folder"]).glob(source[kind]))
    if len(files) != 1:
        raise FileNotFoundError(f"{source['id']}: expected one {kind} file, found {len(files)}")
    return files[0]


def as_text(ids: pa.ChunkedArray, path: Path) -> pa.ChunkedArray:
    """listing_id as text. A float would already have lost digits, so it is refused."""
    if not (pa.types.is_integer(ids.type) or pa.types.is_string(ids.type)):
        raise ValueError(f"{path}: listing_id is stored as {ids.type}, so digits may be lost")
    return ids.cast(pa.string())


def read_source(path: Path) -> tuple[pa.Table, dict]:
    """The listings of one file: listing_id as text and the allowed columns, one row per listing."""
    names = pq.read_schema(path).names
    table = pq.read_table(path, columns=[name for name in ("listing_id", *COLUMNS) if name in names])
    ids = as_text(table["listing_id"], path)

    # A line break inside a title can cut a record in two. The second piece then holds title text where the
    # id should be, and its values sit in the wrong columns. It is not a listing, and it may not be kept.
    is_listing = pc.fill_null(pc.match_substring_regex(ids, r"^[0-9]+$"), False)
    table = table.set_column(table.schema.get_field_index("listing_id"), "listing_id", ids).filter(is_listing)
    stats = {"rows_in_file": len(ids), "not_a_listing": len(ids) - table.num_rows}

    repeated = table.to_pandas().duplicated()
    table = table.filter(pa.array(~repeated))
    stats["repeated"] = int(repeated.sum())
    conflicts = table.num_rows - len(pc.unique(table["listing_id"]))
    if conflicts:
        raise ValueError(f"{path}: {conflicts} rows repeat a listing_id with different values")

    columns = {"listing_id": table["listing_id"]}
    for name, kind in COLUMNS.items():
        if name not in table.column_names:
            columns[name] = pa.nulls(table.num_rows, kind)
            continue
        values = table[name]
        if kind == pa.int64():  # through float, so that "2.0" is accepted and 2.5 is refused
            values = values.cast(pa.float64())
        columns[name] = values.cast(kind)
        if kind == pa.string() and pc.any(pc.match_substring_regex(columns[name], r"://|www\.")).as_py():
            raise ValueError(f"{path}: column {name} holds a link")
    return pa.table(columns), stats


def flat_ids(listing_ids: set[str], path: Path) -> dict[str, str]:
    """The flat_id of every listing. Ids are random, so they reveal nothing, and are kept in the map."""
    known = {}
    if path.exists():
        saved = pq.read_table(path)
        known = dict(zip(saved["listing_id"].to_pylist(), saved["flat_id"].to_pylist(), strict=True))
    used = set(known.values())
    new = listing_ids - known.keys()
    for listing_id in new:
        flat_id = "f" + secrets.token_hex(8)
        while flat_id in used:
            flat_id = "f" + secrets.token_hex(8)
        known[listing_id] = flat_id
        used.add(flat_id)
    if new:
        ordered = sorted(known)
        path.parent.mkdir(parents=True, exist_ok=True)
        unfinished = path.with_suffix(".tmp")
        pq.write_table(
            pa.table({"listing_id": ordered, "flat_id": [known[key] for key in ordered]}), unfinished
        )
        unfinished.replace(path)  # a half-written map would change every flat_id
    return known


def is_tirana(latitude: pa.ChunkedArray, longitude: pa.ChunkedArray) -> pa.ChunkedArray:
    """By position only. A flat without a position is not marked."""
    inside = pc.and_(
        pc.and_(pc.greater_equal(latitude, TIRANA_LATITUDE[0]), pc.less_equal(latitude, TIRANA_LATITUDE[1])),
        pc.and_(
            pc.greater_equal(longitude, TIRANA_LONGITUDE[0]), pc.less_equal(longitude, TIRANA_LONGITUDE[1])
        ),
    )
    return pc.fill_null(inside, False)


def build_listings(root: Path = Path(".")) -> dict[str, dict]:
    """Write the listings table, the manifest and the id map. Returns what was read from each source."""
    sources = json.loads((root / SOURCES).read_text(encoding="utf-8"))
    tables, stats, manifest = {}, {}, []
    for source in sources:
        path = source_file(root, source, "listings")
        table, stats[source["id"]] = read_source(path)
        for name in ("country", "city"):
            if source[name] is not None:  # a value in the file itself is kept
                position = table.schema.get_field_index(name)
                table = table.set_column(position, name, pc.fill_null(table[name], source[name]))
        tables[source["id"]] = table
        manifest.append(
            {
                "source": source["id"],
                "snapshot_date": source["last_month"],
                "rows": tables[source["id"]].num_rows,
                "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
            }
        )

    ids = {value for table in tables.values() for value in table["listing_id"].to_pylist()}
    lookup = flat_ids(ids, root / ID_MAP)

    parts = []
    for source_id, table in tables.items():
        columns = {
            "flat_id": [lookup[value] for value in table["listing_id"].to_pylist()],
            "source": [source_id] * table.num_rows,
            "is_tirana": is_tirana(table["latitude"], table["longitude"]),
            **{name: table[name] for name in COLUMNS},
        }
        parts.append(pa.table(columns, schema=SCHEMA))
    # Sorted by our own id, so that the row order of an original file cannot be used to find a listing.
    listings = pa.concat_tables(parts).sort_by([("source", "ascending"), ("flat_id", "ascending")])

    (root / LISTINGS).parent.mkdir(parents=True, exist_ok=True)
    pq.write_table(listings, root / LISTINGS)
    (root / MANIFEST).write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return stats


def read_calendar(path: Path) -> pa.Table:
    """The months of one file: listing_id as text, month as its first day and the shared columns."""
    wanted = ["listing_id", "date", *CALENDAR_COLUMNS]
    missing = sorted(set(wanted) - set(pq.read_schema(path).names))
    if missing:
        raise ValueError(f"{path}: the calendar lacks {', '.join(missing)}")
    table = pq.read_table(path, columns=wanted)
    dates = table["date"].cast(pa.date32())
    if dates.null_count:
        raise ValueError(f"{path}: {dates.null_count} rows have no date")
    columns = {
        "listing_id": as_text(table["listing_id"], path),
        "month": pc.floor_temporal(dates, unit="month"),
    }
    for name, kind in CALENDAR_COLUMNS.items():
        columns[name] = table[name].cast(kind)  # an empty value stays empty
    return pa.table(columns)


def build_calendar(root: Path = Path(".")) -> dict[str, dict]:
    """Write the calendar table and add it to the manifest. Needs the listings table and the id map.

    A month of a listing that is not in the same source of the listings table is counted and not saved.
    Returns the counts of each source.
    """
    sources = json.loads((root / SOURCES).read_text(encoding="utf-8"))
    manifest = json.loads((root / MANIFEST).read_text(encoding="utf-8"))
    entries = {entry["source"]: entry for entry in manifest}
    saved = pq.read_table(root / ID_MAP)
    lookup = dict(zip(saved["listing_id"].to_pylist(), saved["flat_id"].to_pylist(), strict=True))
    listings = pq.read_table(root / LISTINGS, columns=["source", "flat_id"])

    parts, stats = [], {}
    for source in sources:
        path = source_file(root, source, "calendar")
        table = read_calendar(path)
        flats = pa.array([lookup.get(value) for value in table["listing_id"].to_pylist()], pa.string())
        own = listings.filter(pc.equal(listings["source"], source["id"]))["flat_id"]
        matched = pc.and_(pc.is_valid(flats), pc.is_in(flats, value_set=own.combine_chunks()))
        columns = {
            "flat_id": flats,
            "source": pa.array([source["id"]] * table.num_rows, pa.string()),
            **{name: table[name] for name in ("month", *CALENDAR_COLUMNS)},
        }
        part = pa.table(columns, schema=CALENDAR_SCHEMA).filter(matched)

        # Nothing is removed here. Which of two rows is right is for a person to decide.
        repeated = part.select(["flat_id", "month"]).to_pandas()
        repeated = repeated[repeated.duplicated(keep=False)].sort_values(["flat_id", "month"])
        if len(repeated):
            examples = "; ".join(f"{row.flat_id} {row.month}" for row in repeated.head(6).itertuples())
            raise ValueError(f"{path}: {len(repeated)} rows share a flat and month, for example {examples}")

        parts.append(part)
        stats[source["id"]] = {
            "calendar_rows_in_file": table.num_rows,
            "calendar_rows_without_listing": table.num_rows - part.num_rows,
        }
        months = pc.min_max(part["month"]).as_py()
        entries[source["id"]]["calendar"] = {
            "rows": part.num_rows,
            "rows_without_listing": table.num_rows - part.num_rows,
            "first_month": months["min"] and months["min"].strftime("%Y-%m"),
            "last_month": months["max"] and months["max"].strftime("%Y-%m"),
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        }

    order = [("source", "ascending"), ("flat_id", "ascending"), ("month", "ascending")]
    pq.write_table(pa.concat_tables(parts).sort_by(order), root / CALENDAR)
    (root / MANIFEST).write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return stats


def map_box(root: Path) -> shapely.Polygon:
    """The box around all Tirana flats plus the margin, in metres."""
    flats = pq.read_table(
        root / LISTINGS, columns=["latitude", "longitude"], filters=[("is_tirana", "==", True)]
    )
    points = gpd.points_from_xy(flats["longitude"].to_numpy(), flats["latitude"].to_numpy(), crs=DEGREES)
    west, south, east, north = points.to_crs(METRES).total_bounds
    return shapely.box(
        west - MARGIN_METRES, south - MARGIN_METRES, east + MARGIN_METRES, north + MARGIN_METRES
    )


def read_layer(path: Path, layer: str, bounds: tuple) -> gpd.GeoDataFrame:
    """The part of one map layer that touches the bounds, given in degrees. Returned in metres."""
    table = gpd.read_file(path, layer=layer, bbox=bounds, columns=["osm_id", "fclass", "name"])
    table = table.to_crs(METRES)
    return table.set_geometry(table.geometry.make_valid())


def unique_places(places: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """One row per place. A place stored twice, as points or areas, is kept once.

    Two rows of one type are the same place if they have the same name and are close, or if one is a point
    inside the other's area and one of them has no name. Rows without a name must otherwise be copies.
    """
    names = places["name"].fillna("").str.casefold().str.strip()
    places = places.assign(name=names, area=places.geom_type.str.endswith("Polygon"), unnamed=names == "")
    # The row that stays is an area before a point, and a named one before an unnamed one.
    places = places.sort_values(["area", "unnamed", "osm_id"], ascending=[False, True, True])
    kinds, names, areas = (places[column].to_numpy() for column in ("type", "name", "area"))
    shapes = places.geometry.to_numpy()

    def same(i: int, j: int) -> bool:
        if kinds[i] != kinds[j]:
            return False
        if names[i] and names[i] == names[j]:
            return True
        if areas[i] and areas[j]:
            return shapes[i].equals(shapes[j])
        if areas[i] or areas[j]:
            return (not names[i] or not names[j]) and shapes[i].intersects(shapes[j])
        return names[i] == names[j] and shapes[i].distance(shapes[j]) <= COPY_METRES

    close = places.sindex.query(places.geometry, predicate="dwithin", distance=SAME_PLACE_METRES)
    dropped = set()
    for i, j in sorted(zip(*close.tolist(), strict=True)):
        if i < j and i not in dropped and j not in dropped and same(i, j):
            dropped.add(j)
    return places.iloc[[row for row in range(len(places)) if row not in dropped]]


def build_places(path: Path, box: shapely.Polygon, bounds: tuple) -> pa.Table:
    """The places inside the box, one point for each."""
    found = pd.concat([read_layer(path, layer, bounds) for layer in PLACE_LAYERS], ignore_index=True)
    found = found[found["fclass"].isin(PLACE_TYPES)]
    places = unique_places(found.assign(type=found["fclass"].map(PLACE_TYPES)))
    points = places.geometry.representative_point()  # always inside an area, unlike its centre

    # Animal enclosures are mapped as attractions of their own. They are parts of the zoo, not sights.
    zoos = places.geometry[(places["fclass"] == "zoo") & places["area"]].union_all()
    in_zoo = (places["type"] == "tourist sight") & (places["fclass"] != "zoo") & points.within(zoos)

    keep = points.intersects(box) & ~in_zoo
    positions = points[keep].to_crs(DEGREES)
    table = pa.table(
        {
            "type": places["type"][keep].to_list(),
            "latitude": positions.y.round(6).to_list(),
            "longitude": positions.x.round(6).to_list(),
        },
        schema=PLACE_SCHEMA,
    )
    return table.sort_by([(name, "ascending") for name in PLACE_SCHEMA.names])


def map_features(path: Path, layers: dict, box: shapely.Polygon, bounds: tuple) -> list[tuple]:
    """The shapes of one GeoJSON file as (type, shape) in degrees, cut to the box and simplified.

    All lines of one type become one shape, which keeps the file small. Areas stay apart, because areas
    that touch would make an invalid shape together.
    """
    features = []
    for layer, classes in layers.items():
        table = read_layer(path, layer, bounds)
        if classes:
            table = table[table["fclass"].isin(classes)]
        table = gpd.clip(table, box, keep_geom_type=True).sort_values("osm_id")
        shapes = table.geometry.simplify(SIMPLIFY_METRES).to_crs(DEGREES)
        # Six decimals are about 10 cm. set_precision keeps shapes valid, round drops the float noise.
        shapes = shapely.transform(shapely.set_precision(shapes.to_numpy(), 1e-6), lambda xy: xy.round(6))
        for kind in sorted(table["fclass"].unique()):
            of_kind = shapes[(table["fclass"] == kind).to_numpy()]
            of_kind = of_kind[~shapely.is_empty(of_kind)]
            parts = shapely.get_parts(of_kind)
            if len(parts) and parts[0].geom_type == "LineString":
                features.append((kind, shapely.multilinestrings(parts)))
            else:
                features.extend((kind, shape) for shape in of_kind)
    return features


def geojson(features: list[tuple]) -> str:
    collection = {
        "type": "FeatureCollection",
        "features": [
            {"type": "Feature", "properties": {"type": kind}, "geometry": shapely.geometry.mapping(shape)}
            for kind, shape in features
        ],
    }
    return json.dumps(collection, separators=(",", ":")) + "\n"


def fit(features: list[tuple], name: str) -> tuple[str, list[str]]:
    """The GeoJSON text under the size limit, and the road types dropped to get there."""
    text, dropped = geojson(features), []
    for kind in ROAD_DROP_ORDER:
        if len(text) < MAP_BYTES:
            break
        if any(found == kind for found, _ in features):
            features = [feature for feature in features if feature[0] != kind]
            text, dropped = geojson(features), [*dropped, kind]
    if len(text) >= MAP_BYTES:
        raise ValueError(f"{name}.geojson has {len(text)} bytes and nothing left to drop")
    return text, dropped


def build_map(root: Path = Path(".")) -> dict:
    """Write the places and the three map layers. Needs the listings table. Returns what was written."""
    files = sorted(root.glob(MAP_FILE))
    if len(files) != 1:
        raise FileNotFoundError(f"expected one {MAP_FILE}, found {len(files)}")
    box = map_box(root)
    bounds = tuple(gpd.GeoSeries([box], crs=METRES).to_crs(DEGREES).total_bounds.tolist())

    places = build_places(files[0], box, bounds)
    (root / PLACES).parent.mkdir(parents=True, exist_ok=True)
    pq.write_table(places, root / PLACES)

    (root / MAP_LAYERS).mkdir(parents=True, exist_ok=True)
    sizes, dropped = {}, []
    for name, layers in GEOJSON_LAYERS.items():
        text, removed = fit(map_features(files[0], layers, box, bounds), name)
        (root / MAP_LAYERS / f"{name}.geojson").write_text(text, encoding="utf-8")
        sizes[name] = len(text)
        dropped += removed

    counts = {kind: 0 for kind in dict.fromkeys(PLACE_TYPES.values())}
    for kind in places["type"].to_pylist():
        counts[kind] += 1
    return {"box": bounds, "places": counts, "bytes": sizes, "dropped_roads": dropped}


if __name__ == "__main__":
    listing_counts, calendar_counts = build_listings(), build_calendar()
    for source_id, counts in listing_counts.items():
        print(source_id, counts | calendar_counts[source_id])
    for name, value in build_map().items():
        print(name, value)
