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


if __name__ == "__main__":
    listing_counts, calendar_counts = build_listings(), build_calendar()
    for source_id, counts in listing_counts.items():
        print(source_id, counts | calendar_counts[source_id])
