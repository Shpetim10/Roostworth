"""Check columns, units and ranges with pandera, and keep one row per flat from one source. Tirana: the source
that covers many cities where it has 12 months, otherwise the city file. Other cities: only the source that
covers many cities. Keep entire homes with 12 calendar months, no missing target and few blocked days. Drop
Tirana prices outside the limits, flats around Tirana but outside the city box, and in other cities flats
far from their city, the cheapest and dearest 1% and cities with fewer than 100 flats. Prices stay as they
are in the source: the factor for older Tirana prices is measured and applied by ml/split.py.

Input: the tables in data/raw/, data/sources.json and data/reference/currency.json.
Output: data/processed/flats.parquet and the counted filters in data/processed/filters.json, otherwise an
error naming what failed. Also downloads/check_20.csv, 20 flats to check by eye, none of the test half.
"""

import json
from pathlib import Path

import h3
import numpy as np
import pandas as pd
import pandera.pandas as pa

from ml.load import CALENDAR, ID_MAP, LISTINGS, SOURCES, TIRANA_LATITUDE, TIRANA_LONGITUDE
from ml.zones import km_between

CURRENCY = Path("data/reference/currency.json")
FLATS = Path("data/processed/flats.parquet")
FILTERS = Path("data/processed/filters.json")
CHECK_20 = Path("downloads/check_20.csv")
TEST_CELLS = Path("data/processed/test_cells.json")  # written by ml/split.py
QUIZ = Path("data/processed/quiz.json")  # written by ml/evaluate.py

H3_RESOLUTION = 8

MONTHS = 12
MAX_BLOCKED_DAYS = 180
TIRANA_EUROS = (5, 500)
NEAR_TIRANA_KM = 10  # from the edge of the city box
FAR_KM = 100  # from the middle of the city, so the position or the city name is wrong
TRIM = 0.01
MIN_FLATS = 100
CITY_MEDIAN_USD = (10, 1000)  # real cities lie between 39 and 447, most other currencies far outside

# Raw listing columns that only get a new name.
RENAMED = {
    "latitude": "lat",
    "longitude": "lng",
    "cleaning_fee": "cleaning_fee_usd",
    "ttm_blocked_days": "blocked_days",
    "ttm_avg_length_of_stay": "avg_stay",
}
CHECK_COLUMNS = ["position_ok", "bedrooms_ok", "price_ok", "note"]  # filled in by a person


def in_box(lat: pd.Series, lng: pd.Series) -> pd.Series:
    return lat.between(*TIRANA_LATITUDE) & lng.between(*TIRANA_LONGITUDE)


def income_fits(flats: pd.DataFrame) -> pd.Series:
    """Income is price times nights, in a normal or a leap year. Fails if only one of them changed unit."""
    nights = flats["income_usd"] / flats["rate_usd"]
    fits = [np.isclose(nights, flats["nights_share"] * days, rtol=1e-6) for days in (365, 366)]
    return pd.Series(fits[0] | fits[1], index=flats.index)


def schema(eur_per_usd: float) -> pa.DataFrameSchema:
    """The contract of flats.parquet. Values that may be missing are nullable, never filled."""

    def column(kind: str, low=None, high=None, nullable=False, **options) -> pa.Column:
        checks = [pa.Check.ge(low)] if low is not None else []
        checks += [pa.Check.le(high)] if high is not None else []
        return pa.Column(kind, checks, nullable=nullable, **options)

    def tirana_price(flats: pd.DataFrame) -> pd.Series:
        return ~flats["is_tirana"] | (flats["rate_usd"] * eur_per_usd).between(*TIRANA_EUROS)

    def city_price(flats: pd.DataFrame) -> pd.Series:
        return flats.groupby(["country", "city"])["rate_usd"].transform("median").between(*CITY_MEDIAN_USD)

    return pa.DataFrameSchema(
        {
            "flat_id": column("string", unique=True),
            "source": column("string"),
            "city": column("string"),
            "country": column("string"),
            "is_tirana": column("bool"),
            "lat": column("float64", -90, 90),
            "lng": column("float64", -180, 180),
            "listing_type": column("string", nullable=True),
            "bedrooms": column("Int64", 0, nullable=True),
            "guests": column("Int64", 1, nullable=True),
            "beds": column("Int64", 0, nullable=True),
            "baths": column("float64", 0, nullable=True),
            "amenities": column("string", nullable=True),
            "min_nights": column("Int64", 1, nullable=True),
            "instant_book": column("boolean", nullable=True),
            "professional_management": column("boolean", nullable=True),
            "cleaning_fee_usd": column("float64", 0, nullable=True),
            "rate_usd": pa.Column("float64", [pa.Check.gt(0), pa.Check.lt(np.inf)]),
            "nights_share": pa.Column("float64", [pa.Check.gt(0), pa.Check.le(1)]),
            "income_usd": pa.Column("float64", [pa.Check.gt(0), pa.Check.lt(np.inf)]),
            "blocked_days": column("Int64", 0, MAX_BLOCKED_DAYS),
            "num_reviews": column("Int64", 0, nullable=True),
            "avg_stay": column("float64", 0, nullable=True),
        },
        checks=[
            pa.Check(income_fits, error="income_usd is not rate_usd times nights"),
            pa.Check(tirana_price, error=f"a Tirana rate is outside {TIRANA_EUROS} euros"),
            pa.Check(city_price, error=f"the median rate of a city is outside {CITY_MEDIAN_USD} dollars"),
            pa.Check(
                lambda flats: flats["is_tirana"] | ~in_box(flats["lat"], flats["lng"]),
                error="a flat inside the Tirana box is not marked as Tirana",
            ),
        ],
        strict=True,
        ordered=True,
    )


def last_months(calendar: pd.DataFrame, sources: list[dict]) -> pd.DataFrame:
    """The rows of the last 12 months of each source."""
    if calendar.duplicated(["source", "flat_id", "month"]).any():
        raise ValueError("the calendar repeats a month of a flat")
    last = calendar["source"].map({source["id"]: pd.Period(source["last_month"], "M") for source in sources})
    age = last.map(lambda month: month.ordinal) - pd.PeriodIndex(calendar["month"], freq="M").asi8
    return calendar[age.between(0, MONTHS - 1)]


def yearly(calendar: pd.DataFrame, sources: list[dict]) -> pd.DataFrame:
    """Per source and flat: the months found in the last 12 of the source, and their sums.

    A sum with a missing month or value stays missing.
    """
    groups = last_months(calendar, sources).groupby(["source", "flat_id"])
    sums = groups[["revenue", "reserved_days", "vacant_days"]].sum(min_count=MONTHS)
    return sums.assign(months=groups.size()).reset_index()


def one_row_per_flat(rows: pd.DataFrame, wide: set[str]) -> pd.DataFrame:
    """The row of the source docs/decisions.md names. Rows of two sources are never mixed."""
    is_wide = rows["source"].isin(wide)
    whole_year = rows["months"] == MONTHS
    first = is_wide & (whole_year | ~rows["is_tirana"])
    rank = np.select([first, ~is_wide], [0, 1], default=2)
    order = rows.assign(rank=rank).sort_values(["flat_id", "rank", "source"])
    return order.drop_duplicates("flat_id").drop(columns="rank").reset_index(drop=True)


def km_from_box(lat: pd.Series, lng: pd.Series) -> pd.Series:
    """Distance to the edge of the Tirana box, 0 inside. Good enough for a few dozen kilometres."""
    north = np.maximum(np.maximum(TIRANA_LATITUDE[0] - lat, lat - TIRANA_LATITUDE[1]), 0) * 111.2
    degree = 111.2 * np.cos(np.radians(sum(TIRANA_LATITUDE) / 2))
    east = np.maximum(np.maximum(TIRANA_LONGITUDE[0] - lng, lng - TIRANA_LONGITUDE[1]), 0) * degree
    return np.hypot(north, east)


def select_flats(
    listings: pd.DataFrame, calendar: pd.DataFrame, sources: list[dict], eur_per_usd: float
) -> tuple[pd.DataFrame, dict[str, list[dict]]]:
    """The flats that pass every filter, and what each filter dropped in Tirana and in the other cities."""
    wide = {source["id"] for source in sources if source["city"] is None}
    rows = listings.merge(yearly(calendar, sources), on=["source", "flat_id"], how="left", validate="1:1")
    # A flat that any source places in Tirana may never count as another city.
    rows["is_tirana"] = rows.groupby("flat_id")["is_tirana"].transform("any").astype(bool)

    counts = {"tirana": [], "other_cities": []}

    def count(name: str, before: pd.DataFrame, after: pd.DataFrame, groups=("tirana", "other_cities")):
        for group in groups:
            old, new = (int((table["is_tirana"] == (group == "tirana")).sum()) for table in (before, after))
            counts[group].append({"filter": name, "dropped": old - new, "left": new})

    count("rows_read", rows, rows)
    flats = one_row_per_flat(rows, wide)
    count("one_row_per_flat", rows, flats)

    def keep(name: str, good: pd.Series, only: str | None = None) -> None:
        """Drop the flats that are not good. With `only`, the other group is neither touched nor listed."""
        nonlocal flats
        good = good.fillna(False).astype(bool)
        if only:
            good |= flats["is_tirana"] != (only == "tirana")
        left = flats[good]
        count(name, flats, left, (only,) if only else ("tirana", "other_cities"))
        flats = left

    keep("only_in_a_city_file", flats["source"].isin(wide), "other_cities")
    keep("not_an_entire_home", flats["room_type"] == "entire_home")
    keep("fewer_than_12_months", flats["months"] == MONTHS)

    booked, days = flats["reserved_days"], flats["reserved_days"] + flats["vacant_days"]
    flats = flats.assign(
        rate_usd=flats["revenue"] / booked.where(booked > 0),
        nights_share=booked / days,
        income_usd=flats["revenue"],
    )
    keep("missing_rate_or_nights", flats["rate_usd"].notna() & flats["nights_share"].notna())
    keep("blocked_more_than_180_days", flats["ttm_blocked_days"] <= MAX_BLOCKED_DAYS)
    keep("rate_outside_5_to_500_euros", (flats["rate_usd"] * eur_per_usd).between(*TIRANA_EUROS), "tirana")
    near = km_from_box(flats["latitude"], flats["longitude"]) <= NEAR_TIRANA_KM
    keep("within_10_km_of_the_tirana_box", ~near, "other_cities")

    city = ["is_tirana", "country", "city"]
    middle = flats.groupby(city)[["latitude", "longitude"]].transform("median")
    far = km_between(flats["latitude"], flats["longitude"], middle["latitude"], middle["longitude"]) > FAR_KM
    keep("over_100_km_from_the_city", pd.Series(~far, index=flats.index), "other_cities")

    rates = flats.groupby(city)["rate_usd"]
    low, high = rates.transform("quantile", TRIM), rates.transform("quantile", 1 - TRIM)
    keep("cheapest_and_dearest_1_percent", flats["rate_usd"].between(low, high), "other_cities")
    size = flats.groupby(city)["flat_id"].transform("size")
    keep("city_with_fewer_than_100_flats", size >= MIN_FLATS, "other_cities")

    names = list(schema(eur_per_usd).columns)
    return flats.rename(columns=RENAMED)[names].sort_values("flat_id", ignore_index=True), counts


def read_table(path: Path, columns: list[str] | None = None) -> pd.DataFrame:
    """Whole numbers and yes/no values keep their type when some are missing."""
    table = pd.read_parquet(path, columns=columns, dtype_backend="numpy_nullable")
    kinds = {name: "float64" for name in table.select_dtypes("Float64").columns}
    return table.astype(kinds)


def is_filled_in(path: Path, columns: list[str]) -> bool:
    """Has a person started to fill in these columns of a list to check by eye?"""
    return path.exists() and bool(pd.read_csv(path, dtype=str)[columns].notna().any(axis=None))


def airbnb_links(root: Path, flat_ids: pd.Series) -> list[str]:
    """The Airbnb address of each flat. Only for files in downloads/, which stays out of Git."""
    if flat_ids.empty:
        return []
    ids = pd.read_parquet(root / ID_MAP).set_index("flat_id")["listing_id"]
    if not pd.api.types.is_string_dtype(ids):
        raise ValueError(f"{ID_MAP}: listing_id is not text, so digits may be lost")
    return ["https://www.airbnb.com/rooms/" + ids[flat_id] for flat_id in flat_ids]


def write_check(root: Path, flats: pd.DataFrame, eur_per_usd: float) -> bool:
    """Write 20 random Tirana flats to check by eye, with their prices, so none of the test half. Before the
    halves exist nothing is written. A file a person has started to fill in is kept."""
    path = root / CHECK_20
    if not (root / TEST_CELLS).exists():
        return False
    if is_filled_in(path, CHECK_COLUMNS):
        return False
    tirana = flats[flats["is_tirana"]]
    closed = json.loads((root / TEST_CELLS).read_text(encoding="utf-8"))
    cells = [
        h3.latlng_to_cell(*place, H3_RESOLUTION) for place in zip(tirana["lat"], tirana["lng"], strict=True)
    ]
    tirana = tirana[~pd.Series(cells, index=tirana.index, dtype="object").isin(closed)]
    sample = tirana.sample(min(20, len(tirana)), random_state=42)
    position = [f"{lat}/{lng}" for lat, lng in zip(sample["lat"], sample["lng"], strict=True)]
    marker = [f"mlat={lat}&mlon={lng}" for lat, lng in zip(sample["lat"], sample["lng"], strict=True)]
    table = pd.DataFrame(
        {
            "airbnb": airbnb_links(root, sample["flat_id"]),
            **{name: sample[name].to_list() for name in ("bedrooms", "guests", "beds", "baths")},
            "rate_eur": (sample["rate_usd"] * eur_per_usd).round(2).to_list(),
            "map": [
                f"https://www.openstreetmap.org/?{pin}#map=17/{place}"
                for pin, place in zip(marker, position, strict=True)
            ],
            **dict.fromkeys(CHECK_COLUMNS, ""),
        }
    )
    table.to_csv(path, index=False)
    return True


def build_flats(root: Path = Path(".")) -> tuple[pd.DataFrame, dict[str, list[dict]], bool]:
    """Write the three files. Nothing is written if the contract fails."""
    sources = json.loads((root / SOURCES).read_text(encoding="utf-8"))
    eur_per_usd = json.loads((root / CURRENCY).read_text(encoding="utf-8"))["eur_per_usd"]
    columns = ["source", "flat_id", "month", "revenue", "reserved_days", "vacant_days"]
    listings, calendar = read_table(root / LISTINGS), read_table(root / CALENDAR, columns)

    flats, counts = select_flats(listings, calendar, sources, eur_per_usd)
    flats = schema(eur_per_usd).validate(flats, lazy=True)

    (root / FLATS).parent.mkdir(parents=True, exist_ok=True)
    flats.to_parquet(root / FLATS, index=False)
    (root / FILTERS).write_text(json.dumps(counts, indent=2) + "\n", encoding="utf-8")
    return flats, counts, write_check(root, flats, eur_per_usd)


if __name__ == "__main__":
    table, filters, check_written = build_flats()
    for group, steps in filters.items():
        print(f"\n{group}")
        print(pd.DataFrame(steps).to_string(index=False))
    in_tirana = table["is_tirana"].map({True: "tirana", False: "other_cities"})
    print("\nMissing values")
    print(table.isna().groupby(in_tirana).sum().T.to_string())
    print(
        f"\n{CHECK_20}:",
        "written" if check_written else "not written. It is filled in, or run ml.split first",
    )
