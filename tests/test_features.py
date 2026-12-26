"""The model inputs, on a few made-up flats, and the rent zones from the real table."""

import json

import numpy as np
import pandas as pd
import pytest

from ml import contract, features, load, zones

SQUARE = features.SKANDERBEG_SQUARE
KM = 1 / 111.195  # one kilometre north, in degrees
NOBODY_CAN_KNOW = {
    "review",
    "rating",
    "superhost",
    "favourite",
    "favorite",
    "guest_fav",
    "l90d",
    "90",
    "revenue",
    "income",
    "host",
    "response",
    "rate_",
    "nights_share",
    "reserved",
    "occupancy",
    "blocked",
    "ttm",
    "avg_stay",
    "title",
    "name",
    "description",
}
EVERY_AMENITY = ",".join(features.AMENITIES)


def flat(flat_id, lat, lng, city="Town", country="Land", **extra):
    row = {
        "flat_id": flat_id,
        "source": "wide",
        "country": country,
        "city": city,
        "is_tirana": city == "Tirana",
        "lat": lat,
        "lng": lng,
        "bedrooms": 2,
        "guests": 4,
        "beds": 2,
        "baths": 1.0,
        "amenities": EVERY_AMENITY,
        "min_nights": 2,
        "instant_book": True,
        "professional_management": False,
        "cleaning_fee_usd": 10.0,
        "num_reviews": 5,
        "rate_usd": 50.0,
        "nights_share": 0.5,
        "income_usd": 9125.0,
    }
    return row | extra


def table_of(rows):
    types = dict.fromkeys(("bedrooms", "guests", "beds", "min_nights"), "Int64")
    types |= dict.fromkeys(("instant_book", "professional_management"), "boolean")
    return pd.DataFrame(rows).astype(types | {"amenities": "string"})


@pytest.fixture
def flats():
    """Two Tirana flats, and two towns of the same name 1 and 3 km wide on each side."""
    rows = [flat("t0", *SQUARE, city="Tirana"), flat("t1", SQUARE[0] + 2 * KM, SQUARE[1], city="Tirana")]
    for country, wide in (("Land", 1), ("Other land", 3)):
        rows += [
            flat(f"{country}{step}", 50 + step * wide * KM, 10.0, country=country)
            for step in (-2, -1, 0, 1, 2)
        ]
    return table_of(rows)


@pytest.fixture
def places():
    near, far = SQUARE[0] + 0.49 * KM, SQUARE[0] + 0.51 * KM
    rows = [("cafe", near), ("cafe", SQUARE[0]), ("cafe", far), ("bus stop", near), ("park", far)]
    return pd.DataFrame(rows, columns=["type", "lat"]).assign(lng=SQUARE[1])


def described(flats, places):
    table, lists = features.describe(flats, places, zones.read_zones())
    return table.set_index("flat_id"), lists


def test_a_pin_in_ish_blloku_has_its_rent_level():
    found = zones.nearest_zone(41.3205, 19.8160, zones.read_zones()).loc[0]
    assert found["zone"] == "Ish Blloku"
    assert found["zone_rent_level"] == pytest.approx(1.17, abs=0.005)


def test_the_middle_of_all_zones_is_660_euros():
    table = zones.read_zones()
    assert (table["median_rent_eur"] / table["zone_rent_level"]).round(6).unique().tolist() == [660]


def test_periferi_is_never_the_nearest_zone():
    table = zones.read_zones()
    assert len(table) == 53 and "Periferi" not in set(table["zone"])


def test_distance_in_km():
    assert zones.km_between(*SQUARE, *SQUARE) == 0
    # Tirana to Durrës, about 31 km in a straight line.
    assert zones.km_between(*SQUARE, 41.3231, 19.4414) == pytest.approx(31.5, abs=0.5)


def test_centre_of_tirana_is_the_square_and_of_other_cities_the_middle_flat(flats, places):
    table, _ = described(flats, places)
    assert table.loc[["t0", "t1"], "distance_km"].tolist() == pytest.approx([0, 2], abs=0.01)
    assert table.loc["Land0", "distance_km"] == pytest.approx(0, abs=1e-6)
    assert table.loc["Land2", "distance_km"] == pytest.approx(2, abs=0.01)
    assert table.loc["Other land2", "distance_km"] == pytest.approx(6, abs=0.01)


def test_relative_distance_is_the_same_in_a_small_and_a_large_town(flats, places):
    table, _ = described(flats, places)
    assert table.loc[["Land2", "Other land2"], "distance_relative"].tolist() == pytest.approx(
        [2, 2], abs=0.01
    )


def test_other_city_names_inside_tirana_share_its_centre(flats, places):
    flats.loc[flats["flat_id"] == "t1", "city"] = "Kamëz"
    table, _ = described(flats, places)
    assert table.loc["t1", ["distance_km", "distance_relative"]].tolist() == pytest.approx([2, 2], abs=0.01)


@pytest.mark.parametrize(
    ("km", "zone"),
    [(0, "centre"), (0.99, "centre"), (1, "middle"), (1.5, "middle"), (1.51, "edge"), (9, "edge")],
)
def test_distance_zones(km, zone):
    assert features.distance_zone([km]).tolist() == [zone]


def test_places_within_500_m_are_counted_by_type(flats, places):
    table, _ = described(flats, places)
    counts = table.loc["t0", ["places_cafe", "places_bus_stop", "places_park"]]
    assert counts.tolist() == [2, 1, 0]


def test_amenities_match_whole_names():
    columns = features.amenity_columns(pd.Series(["Hair dryer, Wifi", "Cable TV,Pool table", "TV", "", None]))
    assert columns["amenity_wifi"].tolist()[:4] == [1, 0, 0, 0]
    assert columns["amenity_dryer"].tolist()[:4] == [0, 0, 0, 0]
    assert columns["amenity_tv"].tolist()[:4] == [0, 0, 1, 0]
    assert columns["amenity_pool"].tolist()[:4] == [0, 0, 0, 0]
    assert columns.loc[4].isna().all(), "no list is unknown, not a flat without amenities"


def test_a_misspelled_amenity_is_refused(flats, places):
    flats["amenities"] = flats["amenities"].str.replace("Elevator", "Lift")
    with pytest.raises(ValueError, match="Elevator"):
        described(flats, places)


def test_an_optional_input_needs_every_source(flats, places):
    assert set(features.OPTIONAL) <= set(described(flats, places)[1]["every_city"])
    flats.loc[flats["is_tirana"], "source"] = "tirana-file"
    flats.loc[flats["is_tirana"], "instant_book"] = pd.NA
    lists = described(flats, places)[1]
    assert "instant_book" not in lists["every_city"]
    assert "min_nights" in lists["every_city"]


def test_a_small_flat_without_bedrooms_is_a_studio(flats, places):
    """A larger one, or one with an unknown size, stays empty. A number is never changed."""
    flats.loc[:4, "bedrooms"] = pd.NA
    flats.loc[1, "guests"] = 5
    flats.loc[2, "baths"] = 2.0
    flats.loc[3, "guests"] = pd.NA
    bedrooms = described(flats, places)[0]["bedrooms"].tolist()
    assert bedrooms[0] == bedrooms[4] == 0
    assert np.isnan(bedrooms[1:4]).all()
    assert set(bedrooms[5:]) == {2}


def test_inputs_are_numbers_and_unknown_values_stay_empty(flats, places):
    flats.loc[0, "beds"] = pd.NA
    table, lists = described(flats, places)
    assert np.isnan(table.loc["t0", "beds"])
    inputs = [name for name in lists["every_city"] + lists["tirana_only"] if name != "distance_zone"]
    assert set(table[inputs].dtypes.astype(str)) == {"float64"}


def test_tirana_columns_are_empty_elsewhere(flats, places):
    table, lists = described(flats, places)
    columns = ["cell", *lists["tirana_only"]]
    assert table.loc[["t0", "t1"], columns].notna().all(axis=None)
    assert table.drop(["t0", "t1"])[columns].isna().all(axis=None)


@pytest.mark.parametrize("made", ["committed", "sample"])
def test_no_banned_input_is_in_the_lists(made, flats, places):
    if made == "committed":
        lists = json.loads(features.FEATURE_LIST.read_text(encoding="utf-8"))
    else:
        lists = described(flats, places)[1]
    inputs = lists["every_city"] + lists["tirana_only"]
    assert len(inputs) == len(set(inputs))
    assert not set(inputs) & {*features.NOT_INPUTS, *lists["grouping_only"], "amenities", "listing_type"}
    for name in inputs:
        assert not [word for word in NOBODY_CAN_KNOW if word in f"{name}_"], name
    assert {"city", "cell"} <= set(lists["grouping_only"])


def test_the_committed_lists_match_the_code():
    lists = json.loads(features.FEATURE_LIST.read_text(encoding="utf-8"))
    kinds = pd.read_parquet(load.PLACES)["type"].unique()
    optional = [name for name in features.OPTIONAL if name in lists["every_city"]]
    assert lists["every_city"] == [
        *features.ROOMS,
        *optional,
        *features.AMENITY_COLUMNS,
        *features.DISTANCES,
    ]
    assert set(lists["tirana_only"]) == {
        *(features.column_name("places", kind) for kind in kinds),
        "distance_zone",
        "zone_rent_level",
    }


def test_build_writes_the_table_and_the_lists(tmp_path, flats, places):
    for path in (contract.FLATS, load.PLACES, zones.RENT_ZONES):
        (tmp_path / path).parent.mkdir(parents=True, exist_ok=True)
    flats.to_parquet(tmp_path / contract.FLATS)
    places.rename(columns={"lat": "latitude", "lng": "longitude"}).to_parquet(tmp_path / load.PLACES)
    (tmp_path / zones.RENT_ZONES).write_bytes(zones.RENT_ZONES.read_bytes())
    table, lists = features.build_features(tmp_path)
    assert json.loads((tmp_path / features.FEATURE_LIST).read_text(encoding="utf-8")) == lists
    pd.testing.assert_frame_equal(pd.read_parquet(tmp_path / features.FEATURES), table, check_dtype=False)
    assert "num_reviews" not in table
