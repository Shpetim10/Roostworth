"""Describe each flat. For every city: rooms, guests, beds, baths, amenities and the distance to the centre.
For Tirana only: the H3 resolution 8 cell, places within 500 m, the distance zone (centre, middle or edge)
and zone_rent_level. The cell and the city name are for grouping only, never model inputs.

Input: data/processed/flats.parquet, the places in data/map/ and the rent zones.
Output: a model-ready table in data/processed/ and the input lists in ml/feature_list.json.
"""

import json
from pathlib import Path

import h3
import numpy as np
import pandas as pd

from ml.contract import FLATS, H3_RESOLUTION
from ml.load import PLACES
from ml.zones import km_between, km_to_each, nearest_zone, read_zones

FEATURES = Path("data/processed/features.parquet")
FEATURE_LIST = Path("ml/feature_list.json")

SKANDERBEG_SQUARE = (41.3275, 19.8187)
NEARBY_KM = 0.5
CENTRE_KM, MIDDLE_KM = 1.0, 1.5
# Empty bedrooms up to this size mean a studio. Larger flats stay empty.
STUDIO_GUESTS, STUDIO_BATHS = 4, 1

ROOMS = ["bedrooms", "guests", "beds", "baths"]
DISTANCES = ["distance_km", "distance_relative"]
# Used only if every source fills them in for at least MIN_FILLED of its flats.
OPTIONAL = ["min_nights", "instant_book", "professional_management", "cleaning_fee_usd"]
MIN_FILLED = 0.5
# Things an owner knows about the flat, listed by at least 5% of the flats outside Tirana. Chosen without
# looking at prices or nights. Airbnb's other names mostly show how carefully a host filled in the page.
AMENITIES = [
    "Wifi",
    "Air conditioning",
    "Heating",
    "TV",
    "Kitchen",
    "Washer",
    "Dryer",
    "Dishwasher",
    "Microwave",
    "Oven",
    "Coffee maker",
    "Hair dryer",
    "Iron",
    "Dedicated workspace",
    "Elevator",
    "Private entrance",
    "Patio or balcony",
    "Backyard",
    "BBQ grill",
    "Pool",
    "Gym",
    "Bathtub",
    "Indoor fireplace",
    "Free parking on premises",
    "Paid parking on premises",
    "Free street parking",
    "Crib",
    "High chair",
    "Pets allowed",
    "Long term stays allowed",
]
GROUPING_ONLY = ["source", "country", "city", "cell"]
# In the table next to the inputs, but never one of them.
NOT_INPUTS = ["flat_id", *GROUPING_ONLY, "is_tirana", "lat", "lng", "rate_usd", "nights_share", "income_usd"]


def column_name(prefix: str, name: str) -> str:
    return f"{prefix}_{name.lower().replace(' ', '_')}"


AMENITY_COLUMNS = {column_name("amenity", name): name for name in AMENITIES}


def amenity_columns(amenities: pd.Series) -> pd.DataFrame:
    """1 if the flat lists the amenity, 0 if not, empty if it has no list at all. Whole names only:
    cable TV is not a TV."""
    known = amenities.dropna()
    listed = [{name.strip() for name in names.split(",")} for names in known]
    columns = {column: [float(name in names) for names in listed] for column, name in AMENITY_COLUMNS.items()}
    return pd.DataFrame(columns, index=known.index).reindex(amenities.index)


def bedrooms_with_studios(flats: pd.DataFrame) -> pd.Series:
    """Bedrooms, with 0 for a studio. The sources leave a studio empty and almost never write 0."""
    guests, baths = flats["guests"].astype("float64"), flats["baths"].astype("float64")
    studio = flats["bedrooms"].isna() & (guests <= STUDIO_GUESTS) & (baths <= STUDIO_BATHS)
    return flats["bedrooms"].astype("float64").mask(studio, 0.0)


def distance_columns(flats: pd.DataFrame) -> pd.DataFrame:
    """Distance to the centre in km, and divided by the typical (median) distance in the same city."""
    # Tirana is found by position, so its city names do not matter. Elsewhere two countries can share a name.
    city = [flats["is_tirana"], *(flats[name].mask(flats["is_tirana"], "") for name in ("country", "city"))]
    middle = flats.groupby(city)[["lat", "lng"]].transform("median")
    for name, value in zip(("lat", "lng"), SKANDERBEG_SQUARE, strict=True):
        middle[name] = middle[name].mask(flats["is_tirana"], value)
    km = pd.Series(km_between(flats["lat"], flats["lng"], middle["lat"], middle["lng"]), index=flats.index)
    return pd.DataFrame({"distance_km": km, "distance_relative": km / km.groupby(city).transform("median")})


def typical_km(flats: pd.DataFrame) -> float:
    """The typical distance that distance_relative divides by, worked back from flats of one city. It counts
    every flat of the city, also those not in this table."""
    return float((flats["distance_km"] / flats["distance_relative"]).median())


def distance_zone(km) -> np.ndarray:
    return np.select([np.asarray(km) < CENTRE_KM, np.asarray(km) <= MIDDLE_KM], ["centre", "middle"], "edge")


def tirana_columns(lat, lng, places: pd.DataFrame, zones: pd.DataFrame) -> pd.DataFrame:
    """The inputs and the cell that only exist for Tirana, for any positions there."""
    lat, lng = np.atleast_1d(np.asarray(lat, dtype=float)), np.atleast_1d(np.asarray(lng, dtype=float))
    near = km_to_each(lat, lng, places) <= NEARBY_KM
    counts = {
        column_name("places", kind): near[:, (places["type"] == kind).to_numpy()].sum(axis=1).astype(float)
        for kind in sorted(places["type"].unique())
    }
    return pd.DataFrame(
        {
            "cell": [h3.latlng_to_cell(*position, H3_RESOLUTION) for position in zip(lat, lng, strict=True)],
            **counts,
            "distance_zone": distance_zone(km_between(lat, lng, *SKANDERBEG_SQUARE)),
            "zone_rent_level": nearest_zone(lat, lng, zones)["zone_rent_level"],
        }
    )


def location_inputs(lat, lng, places: pd.DataFrame, zones: pd.DataFrame, typical_km: float) -> pd.DataFrame:
    """The cell and every input that follows from a position, for new positions in Tirana."""
    km = np.atleast_1d(km_between(lat, lng, *SKANDERBEG_SQUARE))
    return tirana_columns(lat, lng, places, zones).assign(distance_km=km, distance_relative=km / typical_km)


def filled_everywhere(flats: pd.DataFrame) -> list[str]:
    """The optional columns that every source has for enough of its flats."""
    lowest = flats[OPTIONAL].notna().groupby(flats["source"]).mean().min()
    return [name for name in OPTIONAL if lowest[name] >= MIN_FILLED]


def describe(
    flats: pd.DataFrame, places: pd.DataFrame, zones: pd.DataFrame
) -> tuple[pd.DataFrame, dict[str, list[str]]]:
    """The model-ready table and the input lists. A value nobody knows stays empty."""
    optional = filled_everywhere(flats)
    amenities = amenity_columns(flats["amenities"])
    unknown = [AMENITY_COLUMNS[name] for name in amenities if not amenities[name].any()]
    if unknown:
        raise ValueError(f"no flat lists these amenities, check the spelling: {unknown}")

    in_tirana = flats[flats["is_tirana"]]
    tirana = tirana_columns(in_tirana["lat"], in_tirana["lng"], places, zones).set_index(in_tirana.index)
    numbers = flats[[*ROOMS, *optional]].astype("float64").assign(bedrooms=bedrooms_with_studios(flats))
    lists = {
        "every_city": [*numbers, *amenities, *DISTANCES],
        "tirana_only": [name for name in tirana if name not in GROUPING_ONLY],
        "grouping_only": GROUPING_ONLY,
    }
    known = flats[[name for name in NOT_INPUTS if name in flats]]
    table = pd.concat([known, numbers, amenities, distance_columns(flats), tirana], axis=1)
    return table[[*NOT_INPUTS, *lists["every_city"], *lists["tirana_only"]]], lists


def read_places(root: Path = Path(".")) -> pd.DataFrame:
    """The places in and around Tirana: type, lat and lng."""
    return pd.read_parquet(root / PLACES).rename(columns={"latitude": "lat", "longitude": "lng"})


def build_features(root: Path = Path(".")) -> tuple[pd.DataFrame, dict[str, list[str]]]:
    """Write the table and the input lists."""
    flats = pd.read_parquet(root / FLATS).astype({"rate_usd": "float64", "nights_share": "float64"})
    table, lists = describe(flats, read_places(root), read_zones(root))
    (root / FEATURES).parent.mkdir(parents=True, exist_ok=True)
    table.to_parquet(root / FEATURES, index=False)
    (root / FEATURE_LIST).parent.mkdir(parents=True, exist_ok=True)
    (root / FEATURE_LIST).write_text(json.dumps(lists, indent=2) + "\n", encoding="utf-8")
    return table, lists


def print_check(table: pd.DataFrame) -> None:
    """Five Tirana flats to check by eye, from the nearest to the farthest. No price and no nights."""
    tirana = table[table["is_tirana"]].sort_values("distance_km")
    flats = tirana.iloc[np.linspace(0, len(tirana) - 1, 5).round().astype(int)].reset_index(drop=True)
    zones = nearest_zone(flats["lat"], flats["lng"], read_zones())
    for number, flat in flats.iterrows():
        nearby = {name: int(flat[name]) for name in table if name.startswith("places_")}
        print(
            f"\nhttps://www.openstreetmap.org/?mlat={flat['lat']}&mlon={flat['lng']}"
            f"#map=17/{flat['lat']}/{flat['lng']}\n  {flat['distance_km']:.2f} km, {flat['distance_zone']}, "
            f"nearest rent zone {zones.loc[number, 'zone']} at {zones.loc[number, 'zone_km']:.2f} km, "
            f"zone_rent_level {flat['zone_rent_level']:.2f}\n  within 500 m: {nearby}"
        )


if __name__ == "__main__":
    model_table, inputs = build_features()
    print(f"{len(model_table)} flats, {int(model_table['is_tirana'].sum())} in Tirana")
    print(
        "Left out, because a source does not have it:", [n for n in OPTIONAL if n not in inputs["every_city"]]
    )
    for group, names in inputs.items():
        print(f"\n{group} ({len(names)}): {', '.join(names)}")
    print_check(model_table)
