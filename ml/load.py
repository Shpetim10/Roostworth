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

import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq

SOURCES = Path("data/sources.json")
LISTINGS = Path("data/raw/listings.parquet")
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

TIRANA_LATITUDE = (41.27, 41.38)
TIRANA_LONGITUDE = (19.72, 19.90)


def read_source(path: Path) -> tuple[pa.Table, dict]:
    """The listings of one file: listing_id as text and the allowed columns, one row per listing."""
    names = pq.read_schema(path).names
    table = pq.read_table(path, columns=[name for name in ("listing_id", *COLUMNS) if name in names])
    ids = table["listing_id"]
    if not (pa.types.is_integer(ids.type) or pa.types.is_string(ids.type)):
        raise ValueError(f"{path}: listing_id is stored as {ids.type}, so digits may be lost")
    ids = ids.cast(pa.string())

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
        files = sorted((root / source["folder"]).glob(source["listings"]))
        if len(files) != 1:
            raise FileNotFoundError(f"{source['id']}: expected one listings file, found {len(files)}")
        table, stats[source["id"]] = read_source(files[0])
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
                "sha256": hashlib.sha256(files[0].read_bytes()).hexdigest(),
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


if __name__ == "__main__":
    for source_id, counts in build_listings().items():
        print(source_id, counts)
