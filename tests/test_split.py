"""The two halves of Tirana, on made-up flats. The real test half is never opened here."""

import json

import numpy as np
import pandas as pd
import pytest

from ml import contract, split

SOURCES = [
    {"id": "wide", "country": None, "city": None, "last_month": "2026-01"},
    {"id": "tirana-file", "country": "Albania", "city": "Tirana", "last_month": "2026-11"},
]
LAST = {source["id"]: source["last_month"] for source in SOURCES}
RATE, NIGHTS = 50.0, 10
FACTOR = 1.2


def tirana_flats():
    """Four cells in each distance zone, with 3 to 6 flats of one to three bedrooms."""
    rows = []
    for zone in split.DISTANCE_ZONES:
        for cell in range(4):
            rows += [
                {
                    "flat_id": f"{zone}-{cell}-{number}",
                    # The last flat of a cell comes from the city file.
                    "source": "tirana-file" if number == cell + 2 else "wide",
                    "is_tirana": True,
                    "city": "Tirana",
                    "cell": f"{zone}-{cell}",
                    "distance_zone": zone,
                    "bedrooms": float(number % 3 + 1),
                    "lat": 41.33,
                    "lng": 19.82,
                }
                for number in range(cell + 3)
            ]
    return pd.DataFrame(rows)


def calendar_of(flat_id, source, rate, months=12):
    return [
        {
            "source": source,
            "flat_id": flat_id,
            "month": month.to_timestamp().date(),
            "revenue": rate * NIGHTS,
            "reserved_days": NIGHTS,
            "vacant_days": month.days_in_month - NIGHTS,
        }
        for month in pd.period_range(end=LAST[source], periods=12, freq="M")[12 - months :]
    ]


def write(root, factor_of=lambda flat_id: FACTOR, others_at=(50.0, 10.0)):
    """The three files ml.split reads. Every older Tirana flat is also in the city file, at a higher price."""
    tirana = tirana_flats()
    others = pd.DataFrame(
        {
            "flat_id": [f"other-{number}" for number in range(5)],
            "source": "wide",
            "is_tirana": False,
            # The name is wrong on purpose: only the position counts.
            "city": ["Tirana", "Town", "Town", "Town", "Town"],
            "lat": others_at[0],
            "lng": others_at[1],
            "bedrooms": 2.0,
        }
    )
    table = pd.concat([tirana, others], ignore_index=True)
    table = table.assign(rate_usd=RATE, nights_share=120 / 365, income_usd=RATE * 120)

    months = []
    for flat in tirana.itertuples():
        if flat.source == "wide":
            months += calendar_of(flat.flat_id, "wide", RATE)
        months += calendar_of(flat.flat_id, "tirana-file", RATE * factor_of(flat.flat_id))

    for path in (split.FEATURES, split.CALENDAR):
        (root / path).parent.mkdir(parents=True, exist_ok=True)
    table.to_parquet(root / split.FEATURES, index=False)
    pd.DataFrame(months).to_parquet(root / split.CALENDAR, index=False)
    (root / split.SOURCES).write_text(json.dumps(SOURCES), encoding="utf-8")
    return root


@pytest.fixture
def root(tmp_path, monkeypatch):
    monkeypatch.delenv("FINAL_TEST", raising=False)
    write(tmp_path)
    split.build_split(tmp_path)
    return tmp_path


@pytest.fixture
def halves(root, monkeypatch):
    """Both made-up halves."""
    with monkeypatch.context() as opened:
        opened.setenv("FINAL_TEST", "1")
        return split.load_tuning(root), split.load_test(root)


def test_no_cell_and_no_flat_is_in_both_halves(halves):
    tuning, test = halves
    assert not set(tuning["cell"]) & set(test["cell"])
    assert not set(tuning["flat_id"]) & set(test["flat_id"])
    assert set(tuning["flat_id"]) | set(test["flat_id"]) == set(tirana_flats()["flat_id"])


def test_both_halves_have_every_distance_zone(halves):
    for half in halves:
        assert set(half["distance_zone"]) == set(split.DISTANCE_ZONES)


def test_no_tirana_flat_is_in_the_other_cities(root):
    others = split.load_other_cities(root)
    assert len(others) == 5
    assert not others["is_tirana"].any()
    assert not contract.in_box(others["lat"], others["lng"]).any()


def test_an_unmarked_flat_inside_tirana_stops_the_other_cities(tmp_path):
    write(tmp_path, others_at=(41.33, 19.82))
    with pytest.raises(ValueError, match="not marked as Tirana"):
        split.load_other_cities(tmp_path)


@pytest.mark.parametrize("value", [None, "", "0", "true"])
def test_the_test_half_is_locked(root, monkeypatch, value):
    if value is not None:
        monkeypatch.setenv("FINAL_TEST", value)
    with pytest.raises(PermissionError, match="locked"):
        split.load_test(root)


def test_the_division_does_not_depend_on_prices_nights_or_row_order(root):
    before = (root / split.TEST_CELLS).read_text(encoding="utf-8")
    table = pd.read_parquet(root / split.FEATURES)
    random = np.random.default_rng(0)
    for name in ("rate_usd", "nights_share", "income_usd"):
        table[name] = random.random(len(table))
    table.sample(frac=1, random_state=0).to_parquet(root / split.FEATURES, index=False)
    split.build_split(root)
    assert (root / split.TEST_CELLS).read_text(encoding="utf-8") == before
    assert not {"rate_usd", "nights_share", "income_usd"} & set(split.USED_TO_DIVIDE)


def test_the_most_balanced_division_wins():
    """Two equal cells per zone and kind of flat, so a perfect division exists: one of each in each half."""
    flats = pd.DataFrame(
        [
            {"cell": f"{zone}-{cell}", "distance_zone": zone, "bedrooms": bedrooms}
            for zone in split.DISTANCE_ZONES
            for cell in range(2)
            for bedrooms in (1.0, 1.0, np.nan)
        ]
    )
    cells = split.choose_test_cells(flats)
    assert sorted(cell.split("-")[0] for cell in cells) == sorted(split.DISTANCE_ZONES)


def test_a_zone_with_a_single_cell_cannot_be_divided():
    flats = tirana_flats()
    with pytest.raises(ValueError, match="both halves"):
        split.choose_test_cells(flats[(flats["distance_zone"] != "edge") | (flats["cell"] == "edge-0")])


def test_the_factor_never_sees_the_test_half(root, tmp_path_factory):
    cells = set(json.loads((root / split.TEST_CELLS).read_text(encoding="utf-8")))
    other = tmp_path_factory.mktemp("other")
    write(other, factor_of=lambda flat_id: 9.0 if flat_id.rsplit("-", 1)[0] in cells else FACTOR)
    _, factor, flats = split.build_split(other)
    tirana = tirana_flats()
    assert factor == FACTOR
    assert flats == ((tirana["source"] == "wide") & ~tirana["cell"].isin(cells)).sum()


def test_the_factor_is_the_median_of_flats_with_12_months_in_both_sources():
    months = []
    for flat_id, factor in {"a": 1.0, "b": 1.1, "c": 2.0}.items():
        months += calendar_of(flat_id, "wide", RATE) + calendar_of(flat_id, "tirana-file", RATE * factor)
    months += calendar_of("short", "wide", RATE, months=11) + calendar_of("short", "tirana-file", RATE * 9)
    months += calendar_of("older only", "wide", RATE)
    factor, flats = split.measure_factor(pd.DataFrame(months), SOURCES)
    assert factor == pytest.approx(1.1)
    assert flats == 3


def test_without_flats_in_both_sources_there_is_no_factor():
    with pytest.raises(ValueError, match="cannot be measured"):
        split.measure_factor(pd.DataFrame(calendar_of("a", "wide", RATE)), SOURCES)


def test_the_factor_changes_only_older_tirana_money(root, halves):
    for half in halves:
        older = half["source"] == "wide"
        assert older.any() and not older.all()
        expected = np.where(older, RATE * FACTOR, RATE)
        assert half["rate_usd"].to_numpy() == pytest.approx(expected)
        assert half["income_usd"].to_numpy() == pytest.approx(expected * 120)
        assert (half["nights_share"] == 120 / 365).all()
    assert (split.load_other_cities(root)["rate_usd"] == RATE).all()
    # The file keeps the prices of the source, so a second run cannot apply the factor twice.
    assert (pd.read_parquet(root / split.FEATURES)["rate_usd"] == RATE).all()
