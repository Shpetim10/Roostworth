"""The hand-made rent table must stay complete."""

import csv
import hashlib
from pathlib import Path

import pytest

PATH = Path("data/reference/rent_zones.csv")
# SHA-256 of the table before the zone centres were added, when lat and lng were empty, with LF line ends.
WITHOUT_CENTRES = "434abcd0db695312af96183df34140a4f6494509fbca7913542d6a7870cab5e1"
needs_table = pytest.mark.skipif(not PATH.exists(), reason="rent_zones.csv is not here yet")


def read_rows() -> list[dict]:
    with PATH.open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))


@needs_table
def test_rent_zones_are_complete():
    rows = read_rows()
    assert len(rows) == 54
    assert {row["cluster"] for row in rows} == set("ABCDE")
    assert all(300 <= int(row["median_rent_eur"]) <= 1000 for row in rows)


@needs_table
def test_only_lat_and_lng_were_added():
    """The BOM, the row order and every other value are as they were."""
    lines = PATH.read_bytes().replace(b"\r\n", b"\n").split(b"\n")
    for number, line in enumerate(lines[1:], 1):
        if line:
            fields = line.split(b",")
            fields[4] = fields[5] = b""  # lat and lng
            lines[number] = b",".join(fields)
    assert hashlib.sha256(b"\n".join(lines)).hexdigest() == WITHOUT_CENTRES


@needs_table
def test_periferi_has_no_centre():
    [row] = [row for row in read_rows() if row["zone"] == "Periferi"]
    assert row["lat"] == row["lng"] == ""


@needs_table
def test_zone_centres_are_positions_around_tirana():
    """A swapped latitude and longitude fails here."""
    for row in read_rows():
        if row["lat"] or row["lng"]:
            assert 41.0 < float(row["lat"]) < 41.6, row["zone"]
            assert 19.5 < float(row["lng"]) < 20.1, row["zone"]
