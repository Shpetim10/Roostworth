"""The contract: its limits, the rules between numbers, and its match with the lists the models use."""

import json
from pathlib import Path

import geopandas as gpd
import h3
import pytest
from pydantic import ValidationError

from api import schemas
from api.main import app
from ml import features

FLAT = {
    "bedrooms": 2,
    "guests": 4,
    "beds": 2,
    "baths": 1,
    "amenities": ["wifi", "washer"],
    "min_nights": None,
    "professional_management": None,
    "cleaning_fee": None,
}
PIN = {"lat": 41.3275, "lng": 19.8187}
ANSWER = {"example": True, "model_version": "test", "data_date": "2026-11-30"}
EARNINGS = {
    "rate": {"low": 47, "likely": 55, "high": 63},
    "nights": {"low": 0.44, "likely": 0.52, "high": 0.6},
    "income": {"low": 8000, "likely": 10439, "high": 13000},
}
PREDICTION = {
    **ANSWER,
    **EARNINGS,
    "baseline_rate": 50,
    "base_rate": 45,
    "reasons": [{"label": "location", "euros": 12.5}, {"label": "everything else", "euros": -2.5}],
    "upgrades": [{"amenity": "dryer", "rate_gain": 1.5, "income_gain": -20}],
    "area": {
        "cell": h3.latlng_to_cell(*PIN.values(), features.H3_RESOLUTION),
        "distance_zone": "centre",
        "zone_rent_level": 1.17,
        "evidence": 40,
        "uncertain": False,
        "typical_error": 0.24,
        "typical_error_city": 0.25,
    },
}
SUMMER = {"share": 0.32, "low": 0.29, "high": 0.36, "even_year": 0.252}
MONTH = {**EARNINGS, "income": {"low": 700, "likely": 880, "high": 1000}}


def names(literal) -> list[str]:
    return list(literal.__args__)


def test_the_flat_asks_for_every_input_an_owner_knows():
    inputs = json.loads(Path("ml/feature_list.json").read_text(encoding="utf-8"))["every_city"]
    from_the_pin = {"distance_km", "distance_relative"}
    fields = {"cleaning_fee_usd" if name == "cleaning_fee" else name for name in schemas.Flat.model_fields}
    asked = (fields - {"amenities"}) | {f"amenity_{name}" for name in names(schemas.Amenity)}
    assert asked == set(inputs) - from_the_pin


def test_lists_match_the_reference_tables():
    rent = json.loads(Path("data/reference/rent_adjustments.json").read_text(encoding="utf-8"))
    assert names(schemas.RentFeature) == list(rent["features"])
    assert names(schemas.RentType)[:-1] == list(rent["type_factor"])
    assert set().union(*schemas.OPPOSITES) <= set(rent["features"])


def test_pins_stay_on_the_drawn_map_and_where_we_know_the_places():
    """The drawn map may be larger. The limits follow the places, because beyond them the models would count
    zero places. If this fails after new data, change the limits in the contract too."""
    west, south, east, north = gpd.read_file("web/public/map/roads.geojson").total_bounds
    places = features.read_places()
    for name, drawn in {"lat": (south, north), "lng": (west, east)}.items():
        limits = schemas.Pin.model_json_schema()["properties"][name]
        assert drawn[0] <= limits["minimum"] < limits["maximum"] <= drawn[1]
        assert limits["minimum"] == pytest.approx(places[name].min(), abs=0.002)
        assert limits["maximum"] == pytest.approx(places[name].max(), abs=0.002)


def test_original_prediction_limits_and_corners_are_preserved():
    """Visual map expansion must not change the agreed inclusive prediction box."""
    prediction = {"lat": (41.290, 41.354), "lng": (19.773, 19.861)}
    properties = schemas.Pin.model_json_schema()["properties"]
    assert {
        name: (properties[name]["minimum"], properties[name]["maximum"]) for name in prediction
    } == prediction
    for lat in prediction["lat"]:
        for lng in prediction["lng"]:
            schemas.Pin(lat=lat, lng=lng)


@pytest.mark.parametrize(
    ("axis", "outside"),
    [("lat", 41.289999), ("lat", 41.354001), ("lng", 19.772999), ("lng", 19.861001)],
)
def test_visual_context_just_outside_each_prediction_edge_is_not_predictable(axis, outside):
    """Being visible on the expanded map does not make a pin valid for prediction."""
    west, south, east, north = json.loads(Path("web/lib/basemap.json").read_text(encoding="utf-8"))["bounds"]
    place = {**PIN, axis: outside}
    assert west < place["lng"] < east
    assert south < place["lat"] < north
    with pytest.raises(ValidationError) as error:
        schemas.Pin(**place)
    assert any(issue["loc"] == (axis,) for issue in error.value.errors())


def test_every_field_is_described_and_always_sent():
    for name, schema in app.openapi()["components"]["schemas"].items():
        assert schema["additionalProperties"] is False, name
        assert set(schema["required"]) == set(schema["properties"]), name
        for field, details in schema["properties"].items():
            assert details.get("description"), f"{name}.{field}"


def test_the_report_reaches_the_app_types():
    assert "ModelReport" in app.openapi()["components"]["schemas"]


@pytest.mark.parametrize(
    "change",
    [
        {"bedrooms": 7},
        {"bedrooms": -1},
        {"guests": 0},
        {"guests": 17},
        {"beds": 0},
        {"baths": 1.3},
        {"cleaning_fee": -1},
        {"cleaning_fee": float("nan")},
        {"amenities": ["wifi", "wifi"]},
        {"amenities": ["helipad"]},
        {"purchase_price": 120000},
    ],
)
def test_flat_refuses(change):
    schemas.Flat(**FLAT)
    with pytest.raises(ValidationError):
        schemas.Flat(**{**FLAT, **change})


@pytest.mark.parametrize("place", [{"lat": 41.3231, "lng": 19.4565}, {"lat": 41.37, "lng": 19.82}])
def test_pin_outside_the_map_is_refused(place):
    """Durrës, and a place in the Tirana box but north of the map."""
    schemas.Pin(**PIN)
    with pytest.raises(ValidationError):
        schemas.Pin(**place)


def test_positions_of_real_flats_are_rounded():
    schemas.RoundedPin(lat=41.328, lng=19.819)
    with pytest.raises(ValidationError):
        schemas.RoundedPin(**PIN)


@pytest.mark.parametrize(
    ("kind", "low", "likely", "high"),
    [
        (schemas.Range, 5, 4, 6),
        (schemas.Range, 4, 5, 4.5),
        (schemas.Range, -1, 0, 1),
        (schemas.ShareRange, 0.5, 0.8, 1.1),
        (schemas.ProfitRange, 0, -1, 1),
    ],
)
def test_ranges_are_in_order_and_within_limits(kind, low, likely, high):
    with pytest.raises(ValidationError):
        kind(low=low, likely=likely, high=high)


def test_a_profit_can_be_a_loss():
    assert schemas.ProfitRange(low=-900, likely=-100, high=400).low == -900


def test_income_is_rate_times_nights():
    schemas.PredictAnswer(**PREDICTION)
    wrong = {"low": 8000, "likely": 10441, "high": 13000}
    with pytest.raises(ValidationError, match="365"):
        schemas.PredictAnswer(**{**PREDICTION, "income": wrong})


def test_reasons_add_up_to_the_rate():
    with pytest.raises(ValidationError, match="add up"):
        schemas.PredictAnswer(**{**PREDICTION, "base_rate": 45.02})


def test_a_year_has_its_twelve_months_in_order():
    months = [{"month": number, **MONTH} for number in range(1, 13)]
    incomes = {"winter_income": EARNINGS["income"], "summer_income": EARNINGS["income"]}
    season = {**ANSWER, **incomes, "usual_summer": SUMMER}
    schemas.SeasonAnswer(**season, months=months)
    for wrong in (months[:11], months[::-1]):
        with pytest.raises(ValidationError):
            schemas.SeasonAnswer(**season, months=wrong)


def test_the_usual_summer_lies_in_its_interval():
    schemas.UsualSummer(**SUMMER)
    with pytest.raises(ValidationError, match="in order"):
        schemas.UsualSummer(**{**SUMMER, "share": 0.37})


def test_rent_features_cannot_contradict_each_other():
    request = {"type": "2+1", "m2": None, "pin": PIN}
    schemas.RentRequest(**request, features=["own_parking", "good_view"])
    for wrong in (["newly_renovated", "needs_work"], ["own_parking", "own_parking"]):
        with pytest.raises(ValidationError):
            schemas.RentRequest(**request, features=wrong)


def test_the_summary_never_gets_private_fields():
    private = {"pin", "lat", "lng", "address", "name", "purchase_price", "costs", "text"}
    assert not private & set(schemas.ExplainRequest.model_fields)
