"""The hand-made rent table must stay complete."""

import csv
from pathlib import Path

import pytest

PATH = Path("data/reference/rent_zones.csv")


@pytest.mark.skipif(not PATH.exists(), reason="rent_zones.csv is not here yet")
def test_rent_zones_are_complete():
    with PATH.open(encoding="utf-8-sig", newline="") as file:
        rows = list(csv.DictReader(file))
    assert len(rows) == 54
    assert {row["cluster"] for row in rows} == set("ABCDE")
    assert all(300 <= int(row["median_rent_eur"]) <= 1000 for row in rows)
