"""Divide the Tirana flats into a tuning half and a test half, whole H3 cells at a time, so that neighbouring
flats stay together. Of many random divisions, take the one best balanced by distance zone and bedrooms,
without looking at prices or nights. The test half opens only when FINAL_TEST=1 is set. Then measure on the
tuning half how much higher prices are in the city file than in the older source that covers many cities.
The loaders multiply the older Tirana prices and incomes by this factor. features.parquet stays without it.

Input: data/processed/features.parquet, data/raw/calendar.parquet and data/sources.json.
Output: the test cells in data/processed/test_cells.json, the factor in data/processed/price_factor.json, and
loaders for the other cities, the tuning half and the test half.
"""

import json
import os
from pathlib import Path

import numpy as np
import pandas as pd

from ml.contract import MONTHS, in_box, read_table, yearly
from ml.features import FEATURES
from ml.load import CALENDAR, SOURCES

TEST_CELLS = Path("data/processed/test_cells.json")
PRICE_FACTOR = Path("data/processed/price_factor.json")

SEED = 42
DIVISIONS = 1000
DISTANCE_ZONES = ["centre", "middle", "edge"]
# All that may be read to choose the halves. No price and no nights.
USED_TO_DIVIDE = ["flat_id", "is_tirana", "cell", "distance_zone", "bedrooms"]


def choose_test_cells(tirana: pd.DataFrame) -> list[str]:
    """The cells of the test half in the most balanced of the random divisions.

    Balance is the difference between the halves in number of flats, added up over every pair of distance
    zone and bedrooms. Unknown bedrooms are a group of their own.
    """
    bedrooms = tirana["bedrooms"].astype("float64").fillna(-1)
    pairs = pd.crosstab(tirana["cell"], [tirana["distance_zone"], bedrooms])
    zones = pd.crosstab(tirana["cell"], tirana["distance_zone"]).reindex(columns=DISTANCE_ZONES, fill_value=0)

    in_test = np.random.default_rng(SEED).random((DIVISIONS, len(pairs))) < 0.5  # one row per division
    difference = np.abs(in_test @ pairs.to_numpy() - ~in_test @ pairs.to_numpy()).sum(axis=1)
    in_both = (in_test @ zones.to_numpy() > 0) & (~in_test @ zones.to_numpy() > 0)
    allowed = in_both.all(axis=1)
    if not allowed.any():
        raise ValueError(f"no division has flats from {DISTANCE_ZONES} in both halves")
    best = np.where(allowed, difference, np.inf).argmin()
    return sorted(pairs.index[in_test[best]])


def many_city_sources(sources: list[dict]) -> set[str]:
    return {source["id"] for source in sources if source["city"] is None}


def measure_factor(calendar: pd.DataFrame, sources: list[dict]) -> tuple[float, int]:
    """The median of city-file price / older price of the same flat, and the number of flats behind it.

    The calendar may only hold flats of the tuning half. A flat counts with 12 months in both sources.
    """
    year = yearly(calendar, sources)
    year = year[(year["months"] == MONTHS) & (year["reserved_days"] > 0)].set_index("flat_id")
    price = (year["revenue"] / year["reserved_days"]).astype("float64")
    older = year["source"].isin(many_city_sources(sources))
    ratio = (price[~older] / price[older]).dropna()
    if ratio.empty:
        raise ValueError("no tuning flat has 12 months in both sources, so the factor cannot be measured")
    return float(ratio.median()), len(ratio)


def load_other_cities(root: Path = Path(".")) -> pd.DataFrame:
    """Every flat outside Tirana."""
    table = pd.read_parquet(root / FEATURES)
    others = table[~table["is_tirana"]].reset_index(drop=True)
    if in_box(others["lat"], others["lng"]).any():
        raise ValueError(f"{FEATURES}: a flat inside the Tirana box is not marked as Tirana")
    return others


def load_half(root: Path, test: bool) -> pd.DataFrame:
    """One half of the Tirana flats, with the factor in the price and income of the older rows."""
    cells = json.loads((root / TEST_CELLS).read_text(encoding="utf-8"))
    factor = json.loads((root / PRICE_FACTOR).read_text(encoding="utf-8"))["factor"]
    sources = json.loads((root / SOURCES).read_text(encoding="utf-8"))
    table = pd.read_parquet(root / FEATURES)
    half = table[table["is_tirana"] & (table["cell"].isin(cells) == test)].reset_index(drop=True)
    older = half["source"].isin(many_city_sources(sources))
    money = ["rate_usd", "income_usd"]
    half[money] = half[money].mask(older, half[money] * factor)
    return half


def load_tuning(root: Path = Path(".")) -> pd.DataFrame:
    """The half of Tirana that models may learn from."""
    return load_half(root, test=False)


def load_test(root: Path = Path(".")) -> pd.DataFrame:
    """The locked half. Only the final test script may open it, once."""
    if os.environ.get("FINAL_TEST") != "1":
        raise PermissionError("the test half is locked. Only the final test script may open it")
    return load_half(root, test=True)


def build_split(root: Path = Path(".")) -> tuple[pd.DataFrame, float, int]:
    """Write the test cells, then the factor. Returns what was used to divide, with the half of each flat."""
    flats = pd.read_parquet(root / FEATURES, columns=USED_TO_DIVIDE)
    tirana = flats[flats["is_tirana"]].reset_index(drop=True)
    cells = choose_test_cells(tirana)
    tirana["half"] = np.where(tirana["cell"].isin(cells), "test", "tuning")

    columns = ["source", "flat_id", "month", "revenue", "reserved_days", "vacant_days"]
    calendar = read_table(root / CALENDAR, columns)
    calendar = calendar[calendar["flat_id"].isin(tirana.loc[tirana["half"] == "tuning", "flat_id"])]
    sources = json.loads((root / SOURCES).read_text(encoding="utf-8"))
    factor, measured_on = measure_factor(calendar, sources)

    (root / TEST_CELLS).write_text(json.dumps(cells, indent=2) + "\n", encoding="utf-8")
    record = {"factor": round(factor, 4), "tuning_flats_in_both_sources": measured_on}
    (root / PRICE_FACTOR).write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    return tirana, record["factor"], measured_on


if __name__ == "__main__":
    divided, price_factor, flats_in_both = build_split()
    half = divided["half"]
    bedrooms = divided["bedrooms"].map("{:.0f}".format, na_action="ignore").fillna("unknown")
    print(divided.groupby("half").agg(flats=("flat_id", "size"), cells=("cell", "nunique")).to_string())
    print("\n" + pd.crosstab(divided["distance_zone"], half).loc[DISTANCE_ZONES].to_string())
    print("\n" + pd.crosstab(bedrooms.rename("bedrooms"), half).to_string())
    print("\n" + pd.crosstab([divided["distance_zone"], bedrooms.rename("bedrooms")], half).to_string())
    print(
        f"\nFactor for older Tirana prices: {price_factor}, from {flats_in_both} tuning flats in both sources"
    )
