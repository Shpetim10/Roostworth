"""The made-up answers: they fit the contract, are marked as examples and agree with each other."""

import json
from calendar import monthrange

import h3
import pytest
from fastapi.testclient import TestClient

from api import schemas
from api.main import EXAMPLES, POST_STUBS, app
from ml import features
from ml.clusters import NAMES
from tests.test_schemas import EARNINGS, FLAT, PIN

client = TestClient(app)

# The flat of every example, the same as the default of the form.
EXAMPLE_FLAT = {**FLAT, "amenities": ["wifi", "air_conditioning", "washer"]}
AT_PIN = {"flat": EXAMPLE_FLAT, "pin": PIN}
REQUESTS = {
    "/predict": AT_PIN,
    "/predict-grid": {"flat": EXAMPLE_FLAT},
    "/similar": AT_PIN,
    "/rent-estimate": {"type": "2+1", "m2": None, "pin": PIN, "features": []},
    "/explain": {
        **EARNINGS,
        "language": "en",
        "bedrooms": 2,
        "distance_zone": "centre",
        "uncertain": False,
        "summer_income": None,
        "winter_income": None,
        "airbnb_profit": {"low": 3000, "likely": 5673, "high": 8000},
        "monthly_rent": None,
        "rent_profit": None,
        "profit_difference": None,
        "winner": None,
        "break_even_nights": None,
        "airbnb_payback_years": None,
        "rent_payback_years": None,
    },
}
SCHEMAS = {
    **{path.removeprefix("/"): answer for path, (_, _, answer) in POST_STUBS.items()},
    # Keep validating the saved fixture after its endpoint gains a real implementation.
    "predict": schemas.PredictAnswer,
    "season": schemas.SeasonAnswer,
    "predict-grid": schemas.GridAnswer,
    "segment": schemas.SegmentAnswer,
    "similar": schemas.SimilarAnswer,
    "rent-estimate": schemas.RentAnswer,
    "quiz": schemas.QuizAnswer,
    "model_report": schemas.ModelReport,
}


def read(name: str) -> dict:
    return json.loads((EXAMPLES / f"{name}.json").read_text(encoding="utf-8"))


def test_every_file_has_a_schema():
    assert {file.stem for file in EXAMPLES.iterdir()} == set(SCHEMAS)


@pytest.mark.parametrize("name", SCHEMAS)
def test_example_fits_the_contract_and_says_it_is_one(name):
    assert SCHEMAS[name].model_validate(read(name)).example is True


@pytest.mark.parametrize("path", POST_STUBS)
def test_endpoint_sends_its_example(path):
    response = client.post(path, json=REQUESTS[path])
    assert response.status_code == 200
    assert response.json() == read(path.removeprefix("/"))


def test_quiz_sends_its_example():
    assert client.get("/quiz").json() == read("quiz")


def test_prediction_is_the_flat_of_the_plan():
    answer = read("predict")
    assert answer["rate"] == {"low": 47, "likely": 55, "high": 63}
    assert answer["nights"] == {"low": 0.44, "likely": 0.52, "high": 0.6}
    assert answer["income"]["likely"] == 10439


def test_reasons_add_up_to_the_rate():
    answer = read("predict")
    total = answer["base_rate"] + sum(reason["euros"] for reason in answer["reasons"])
    assert total == pytest.approx(answer["rate"]["likely"], abs=0.01)


def test_upgrades_are_exactly_what_the_flat_lacks():
    listed = [upgrade["amenity"] for upgrade in read("predict")["upgrades"]]
    assert sorted(listed) == sorted(set(schemas.Amenity.__args__) - set(EXAMPLE_FLAT["amenities"]))


def test_months_add_up_to_the_year():
    season, year = read("season"), read("predict")
    months = {entry["month"]: entry for entry in season["months"]}
    days = {number: monthrange(2026, number)[1] for number in months}
    income = {number: entry["income"]["likely"] for number, entry in months.items()}
    booked = {number: entry["nights"]["likely"] * days[number] for number, entry in months.items()}

    assert sum(income.values()) == pytest.approx(year["income"]["likely"], abs=0.01)
    assert sum(booked.values()) / 365 == pytest.approx(year["nights"]["likely"], abs=0.001)
    for number, entry in months.items():
        assert income[number] == pytest.approx(booked[number] * entry["rate"]["likely"], abs=0.01)
    assert season["winter_income"]["likely"] == pytest.approx(income[12] + income[1] + income[2], abs=0.01)
    assert season["summer_income"]["likely"] == pytest.approx(income[6] + income[7] + income[8], abs=0.01)


def test_the_usual_summer_is_the_same_on_every_screen_and_fits_the_months():
    season = read("season")
    booked = {m["month"]: m["nights"]["likely"] * monthrange(2026, m["month"])[1] for m in season["months"]}
    assert season["usual_summer"] == read("predict-grid")["usual_summer"]
    summer = sum(booked[month] for month in (6, 7, 8)) / sum(booked.values())
    assert season["usual_summer"]["share"] == pytest.approx(summer, abs=0.005)


def test_the_example_group_has_one_of_our_names():
    answer = read("segment")
    assert (answer["name"], answer["description"]) in NAMES.values()


def test_grid_has_the_real_hexagons_of_the_drawn_map():
    cells = [cell["cell"] for cell in read("predict-grid")["cells"]]
    centre = h3.latlng_to_cell(*features.SKANDERBEG_SQUARE, features.H3_RESOLUTION)
    limits = schemas.Pin.model_json_schema()["properties"]

    def on_the_map(cell: str) -> bool:
        position = zip(("lat", "lng"), h3.cell_to_latlng(cell), strict=True)
        return all(limits[name]["minimum"] <= value <= limits[name]["maximum"] for name, value in position)

    assert len(cells) == len(set(cells))
    assert set(cells) == {cell for cell in h3.grid_disk(centre, 15) if on_the_map(cell)}


def test_map_and_simulator_show_the_same_flat():
    answer = read("predict")
    cells = {cell["cell"]: cell for cell in read("predict-grid")["cells"]}
    here = cells[h3.latlng_to_cell(*PIN.values(), features.H3_RESOLUTION)]
    shown = {**answer["area"], **{name: answer[name] for name in ("rate", "nights", "income")}}
    assert {name: here[name] for name in shown} == shown
    assert here["typical_rent"] == read("rent-estimate")["rent"]["likely"]


def test_rent_steps_lead_to_the_rent():
    answer = read("rent-estimate")
    rent = answer["steps"][0]["rent"]
    for step in answer["steps"]:
        rent *= step["factor"]
        assert step["rent"] == pytest.approx(rent, abs=0.01)
    assert rent == pytest.approx(answer["rent"]["likely"], abs=0.01)


def test_report_agrees_with_itself():
    report = read("model_report")
    errors = {result["version"]: result["errors"] for result in report["versions"]}
    for gain, other in (("gain_over_baseline", "baseline"), ("gain_over_tirana_only", "tirana_only")):
        for measure, estimate in report[gain].items():
            expected = errors[other][measure]["value"] - errors[report["shipped"]][measure]["value"]
            assert estimate["value"] == pytest.approx(expected, abs=0.001)
    assert sum(zone["flats"] for zone in report["zones"]) == report["test_flats"]
    off = [
        abs(flat["predicted_rate"]["likely"] - flat["real_rate"]) / flat["real_rate"]
        for flat in report["worst_flats"]
    ]
    assert off == sorted(off, reverse=True)
