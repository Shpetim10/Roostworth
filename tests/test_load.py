"""The listings and calendar tables, built from a tiny made-up sample."""

import json
from datetime import date
from decimal import Decimal

import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from ml import load

LONG_ID = 1234567890123456789  # a float would lose its last digits
INSIDE = ("41.3275", "19.8187")
OUTSIDE = ("42.0", "21.0")


def text_row(listing_id, position, **extra):
    """A row of a source that stores everything as text and repeats nothing about hosts but the id."""
    row = {
        "listing_id": listing_id,
        "city": "Somewhere",
        "latitude": position[0],
        "longitude": position[1],
        "bedrooms": "2",
        "instant_book": "true",
        "ttm_avg_rate": "50.5",
        "cover_photo_url": "https://example.invalid/photo.jpg",
        "host_id": "77",
    }
    return {**row, **extra}


def typed_row(listing_id, position):
    """A row of a source with typed columns and personal text."""
    return {
        "listing_id": listing_id,
        "latitude": Decimal(position[0]),
        "longitude": Decimal(position[1]),
        "bedrooms": 2,
        "instant_book": True,
        "exact_location": False,
        "ttm_avg_rate": 60.0,
        "host_name": "Made Up Host",
        "listing_name": "Made up title",
    }


def month_row(listing_id, day, **extra):
    """A month of a flat. The columns a calendar shares, one that is not shared and personal text."""
    row = dict.fromkeys(load.CALENDAR_COLUMNS, 1) | {"listing_id": listing_id, "date": day}
    return {**row, "state": "Made Up State", "guest_name": "Made Up Guest", **extra}


def write_sample(root, first=None, second=None, first_months=None, second_months=None):
    broken = dict.fromkeys(text_row("", OUTSIDE)) | {"listing_id": 'rest of a title"'}
    first = first or [
        text_row(str(LONG_ID), INSIDE),
        text_row("501", OUTSIDE),
        text_row("502", (None, None)),
        broken,
        broken,
        text_row("501", OUTSIDE),
    ]
    second = second or [typed_row(LONG_ID, INSIDE), typed_row(900, INSIDE)]
    first_months = first_months or [
        month_row(LONG_ID, date(2025, 12, 1), revenue=10.0),
        month_row(LONG_ID, date(2026, 2, 1), reserved_days=0, booked_rate_avg=None),  # January is missing
        month_row(501, date(2025, 12, 1)),
        month_row(900, date(2025, 12, 1)),  # a listing of the other source only
        month_row(12345, date(2025, 12, 1)),  # a listing of no source
    ]
    second_months = second_months or [
        month_row(LONG_ID, date(2025, 12, 17), revenue=20.0),
        month_row(900, date(2025, 12, 1)),
    ]
    sources = []
    places = {"one": (None, None), "two": ("Made Up Land", "Made Up Town")}
    for name, rows, months in (("one", first, first_months), ("two", second, second_months)):
        folder = root / "downloads" / name
        folder.mkdir(parents=True)
        pq.write_table(pa.Table.from_pylist(rows), folder / "some-listings.parquet")
        pq.write_table(pa.Table.from_pylist(months), folder / "some-past.parquet")
        sources.append(
            {
                "id": name,
                "country": places[name][0],
                "city": places[name][1],
                "folder": f"downloads/{name}",
                "listings": "*listing*.parquet",
                "calendar": "*past*.parquet",
                "last_month": "2026-01",
            }
        )
    (root / "data").mkdir()
    (root / load.SOURCES).write_text(json.dumps(sources), encoding="utf-8")


@pytest.fixture
def built(tmp_path):
    write_sample(tmp_path)
    stats = load.build_listings(tmp_path)
    return tmp_path, stats, pq.read_table(tmp_path / load.LISTINGS)


def flat_id_of(root, listing_id):
    pairs = pq.read_table(root / load.ID_MAP).to_pylist()
    return {pair["listing_id"]: pair["flat_id"] for pair in pairs}[str(listing_id)]


def test_only_allowed_columns_get_through(built):
    _, _, table = built
    assert table.column_names == ["flat_id", "source", "is_tirana", *load.COLUMNS]
    values = {str(value) for row in table.to_pylist() for value in row.values()}
    assert not values & {"Made Up Host", "Made up title", 'rest of a title"', "77", str(LONG_ID)}
    assert not any("://" in value for value in values)


def test_same_listing_gets_one_flat_id(built):
    root, _, table = built
    flat = flat_id_of(root, LONG_ID)
    assert sorted(row["source"] for row in table.to_pylist() if row["flat_id"] == flat) == ["one", "two"]
    assert str(LONG_ID) not in flat
    assert len(set(table["flat_id"].to_pylist())) == 4


def test_no_source_and_flat_appears_twice(built):
    _, stats, table = built
    pairs = list(zip(table["source"].to_pylist(), table["flat_id"].to_pylist(), strict=True))
    assert len(pairs) == len(set(pairs)) == 5
    assert stats["one"] == {"rows_in_file": 6, "not_a_listing": 2, "repeated": 1}


def test_tirana_is_decided_by_position(built):
    root, _, table = built
    marks = {(row["source"], row["flat_id"]): row["is_tirana"] for row in table.to_pylist()}
    assert marks["one", flat_id_of(root, LONG_ID)] is True
    assert marks["one", flat_id_of(root, 501)] is False
    assert marks["one", flat_id_of(root, 502)] is False  # no position
    assert marks["two", flat_id_of(root, 900)] is True


def test_missing_values_stay_missing(built):
    _, _, table = built
    by_source = {row["source"]: row for row in table.to_pylist()}
    assert by_source["one"]["exact_location"] is None
    assert by_source["one"]["country"] is None


def test_city_and_country_come_from_the_source_when_the_file_has_none(built):
    _, _, table = built
    places = {(row["source"], row["country"], row["city"]) for row in table.to_pylist()}
    assert places == {("one", None, "Somewhere"), ("two", "Made Up Land", "Made Up Town")}


def test_running_twice_gives_the_same_files(built):
    root, _, _ = built
    paths = [root / path for path in (load.LISTINGS, load.MANIFEST, load.ID_MAP)]
    first = [path.read_bytes() for path in paths]
    load.build_listings(root)
    assert [path.read_bytes() for path in paths] == first


def test_listing_repeated_with_other_values_is_refused(tmp_path):
    write_sample(tmp_path, first=[text_row("501", OUTSIDE), text_row("501", INSIDE)])
    with pytest.raises(ValueError, match="different values"):
        load.build_listings(tmp_path)


def test_link_in_an_allowed_column_is_refused(tmp_path):
    write_sample(tmp_path, first=[text_row("501", OUTSIDE, city="https://example.invalid/a")])
    with pytest.raises(ValueError, match="holds a link"):
        load.build_listings(tmp_path)


@pytest.fixture
def calendar(built):
    root, _, listings = built
    stats = load.build_calendar(root)
    return root, stats, listings, pq.read_table(root / load.CALENDAR)


def months_of(table, root, source, listing_id):
    flat = flat_id_of(root, listing_id)
    return {
        row["month"]: row for row in table.to_pylist() if (row["source"], row["flat_id"]) == (source, flat)
    }


def test_calendar_keeps_only_the_shared_columns(calendar):
    _, _, _, table = calendar
    assert table.column_names == ["flat_id", "source", "month", *load.CALENDAR_COLUMNS]
    values = {str(value) for row in table.to_pylist() for value in row.values()}
    assert not values & {"Made Up State", "Made Up Guest", str(LONG_ID)}


def test_one_calendar_row_per_source_flat_and_month(calendar):
    _, _, _, table = calendar
    keys = [(row["source"], row["flat_id"], row["month"]) for row in table.to_pylist()]
    assert len(keys) == len(set(keys)) == 5


def test_month_is_its_first_day_and_two_sources_stay_apart(calendar):
    root, _, _, table = calendar
    assert months_of(table, root, "one", LONG_ID)[date(2025, 12, 1)]["revenue"] == 10.0
    assert months_of(table, root, "two", LONG_ID)[date(2025, 12, 1)]["revenue"] == 20.0


def test_missing_month_and_missing_value_stay_missing(calendar):
    root, _, _, table = calendar
    months = months_of(table, root, "one", LONG_ID)
    assert sorted(months) == [date(2025, 12, 1), date(2026, 2, 1)]
    assert months[date(2026, 2, 1)]["reserved_days"] == 0
    assert months[date(2026, 2, 1)]["booked_rate_avg"] is None


def test_every_calendar_flat_is_a_listing_of_the_same_source(calendar):
    root, stats, listings, table = calendar
    known = {(row["source"], row["flat_id"]) for row in listings.to_pylist()}
    assert {(row["source"], row["flat_id"]) for row in table.to_pylist()} <= known
    assert stats["one"] == {"calendar_rows_in_file": 5, "calendar_rows_without_listing": 2}
    assert stats["two"] == {"calendar_rows_in_file": 2, "calendar_rows_without_listing": 0}


def test_calendar_makes_no_new_flat_id(built):
    root, _, _ = built
    before = (root / load.ID_MAP).read_bytes()
    load.build_calendar(root)
    assert (root / load.ID_MAP).read_bytes() == before


def test_manifest_counts_the_calendars(calendar):
    root, _, _, _ = calendar
    entry = json.loads((root / load.MANIFEST).read_text(encoding="utf-8"))[0]
    assert entry["rows"] == 3  # the listings entry stays
    assert entry["calendar"]["rows"] == 3
    assert entry["calendar"]["rows_without_listing"] == 2
    assert (entry["calendar"]["first_month"], entry["calendar"]["last_month"]) == ("2025-12", "2026-02")


def test_running_twice_gives_the_same_calendar(calendar):
    root, _, _, _ = calendar
    paths = [root / path for path in (load.CALENDAR, load.MANIFEST)]
    first = [path.read_bytes() for path in paths]
    load.build_listings(root)
    load.build_calendar(root)
    assert [path.read_bytes() for path in paths] == first


def test_month_repeated_for_a_flat_is_refused_and_shown(tmp_path):
    write_sample(
        tmp_path, first_months=[month_row(501, date(2025, 12, 1)), month_row(501, date(2025, 12, 9))]
    )
    load.build_listings(tmp_path)
    with pytest.raises(ValueError, match="share a flat and month, for example f[0-9a-f]{16} 2025-12-01"):
        load.build_calendar(tmp_path)
    assert not (tmp_path / load.CALENDAR).exists()


def test_calendar_without_a_shared_column_is_refused(tmp_path):
    write_sample(tmp_path, first_months=[{"listing_id": 501, "date": date(2025, 12, 1)}])
    load.build_listings(tmp_path)
    with pytest.raises(ValueError, match="the calendar lacks"):
        load.build_calendar(tmp_path)
