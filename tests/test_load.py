"""The listings table, built from a tiny made-up sample."""

import json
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


def write_sample(root, first=None, second=None):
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
    sources = []
    places = {"one": (None, None), "two": ("Made Up Land", "Made Up Town")}
    for name, rows in (("one", first), ("two", second)):
        folder = root / "downloads" / name
        folder.mkdir(parents=True)
        pq.write_table(pa.Table.from_pylist(rows), folder / "some-listings.parquet")
        sources.append(
            {
                "id": name,
                "country": places[name][0],
                "city": places[name][1],
                "folder": f"downloads/{name}",
                "listings": "*listing*.parquet",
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
