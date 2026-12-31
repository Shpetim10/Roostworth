"""The live predictions, at a pin and on the map, from the saved models in Git and without listing data."""

import json
import os
import shutil
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import date
from time import perf_counter

import h3
import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sklearn.pipeline import Pipeline

from api import main, schemas
from api.main import app, get_predictor
from ml import features, predict
from ml.baseline import VALIDATION
from ml.clusters import NAMES
from ml.contract import CURRENCY, H3_RESOLUTION
from ml.hexagons import cells_of_the_map, describe_cells, rounded_positions
from ml.load import PLACES
from ml.predict import Predictor, WrongModels, short_version
from ml.rent import ADJUSTMENTS, RentEstimator
from ml.season import DAYS, SEASONS
from ml.trained import FILES, MANIFEST, MODELS, SAVED, predict_ranges
from ml.zones import RENT_ZONES, read_zones
from tests.test_schemas import FLAT, PIN, names

PATHS = [*(MODELS / file for file in SAVED), MANIFEST]
ASKED = {"flat": {**FLAT, "min_nights": 1, "cleaning_fee": 8}, "pin": PIN}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as connection:
        yield connection


@pytest.fixture(scope="module")
def predictor():
    return get_predictor()


@pytest.fixture
def root(tmp_path):
    """Only the files the service needs. All of them are in Git, and none holds a listing."""
    for path in [*PATHS, VALIDATION, CURRENCY, PLACES, RENT_ZONES, ADJUSTMENTS]:
        (tmp_path / path).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, tmp_path / path)
    return tmp_path


def asked(flat=None, pin=None):
    return {"flat": ASKED["flat"] | (flat or {}), "pin": ASKED["pin"] | (pin or {})}


def ask(client, flat=None, pin=None):
    response = client.post("/predict", json=asked(flat, pin))
    assert response.status_code == 200
    return response.json()


def ask_season(client, flat=None):
    response = client.post("/season", json=asked(flat))
    assert response.status_code == 200
    return response.json()


def ask_segment(client, flat=None, rate=None, pin=None):
    """With the price that /predict gives this flat, as the app does it. Without a pin the flat is 0.9 km from
    the square, like the middle one of ours."""
    pin = pin or {"lat": 41.336}
    rate = rate or ask(client, flat, pin)["rate"]["likely"]
    response = client.post("/segment", json=asked(flat, pin) | {"rate": rate})
    assert response.status_code == 200
    return response.json()


def ask_map(client, flat=None):
    response = client.post("/predict-grid", json={"flat": asked(flat)["flat"]})
    assert response.status_code == 200
    return response.json()


def inputs_of(predictor, request):
    """What the models get for this request."""
    places, zones = features.read_places(), read_zones()
    here = features.location_inputs(
        request.pin.lat, request.pin.lng, places, zones, predictor.price.typical_km
    )
    return predictor.describe(request.flat, here)


def test_the_answer_is_live_and_fits_the_contract(client):
    """The contract itself checks the order of each range, the income and the sum of the reasons."""
    answer = ask(client)
    schemas.PredictAnswer.model_validate(answer)
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    assert answer["example"] is False
    assert manifest["code_version"].startswith(answer["model_version"].removesuffix("-changed"))
    assert answer["data_date"] == manifest["data_date"]
    assert len(answer["reasons"]) == 9


def test_health_names_the_loaded_models(client):
    answer = ask(client)
    expected = {"status": "ok", "model_version": answer["model_version"], "data_date": answer["data_date"]}
    assert client.get("/health").json() == expected


@pytest.mark.parametrize(
    "flat",
    [
        {"bedrooms": 0, "guests": 1, "beds": 1, "baths": 0.5, "amenities": []},
        {"bedrooms": 6, "guests": 16, "beds": 16, "baths": 6, "amenities": names(schemas.Amenity)},
        {"min_nights": None, "cleaning_fee": None, "professional_management": None},
        {"min_nights": 30, "cleaning_fee": 200, "professional_management": True},
        {"cleaning_fee": 0},
    ],
)
def test_the_limits_of_the_form_get_an_answer(client, flat):
    answer = ask(client, flat)
    lacking = set(names(schemas.Amenity)) - set(asked(flat)["flat"]["amenities"])
    assert {upgrade["amenity"] for upgrade in answer["upgrades"]} == lacking
    assert len(answer["upgrades"]) == len(lacking)


def test_an_upgrade_is_the_difference_to_the_same_flat_with_it(client):
    before = ask(client)
    after = ask(client, {"amenities": [*FLAT["amenities"], "dishwasher"]})
    gain = next(upgrade for upgrade in before["upgrades"] if upgrade["amenity"] == "dishwasher")
    for name, target in {"rate_gain": "rate", "income_gain": "income"}.items():
        assert gain[name] == pytest.approx(after[target]["likely"] - before[target]["likely"])


def test_dollars_become_euros_once(predictor):
    request = schemas.FlatAtPin.model_validate(ASKED)
    answer, inputs = predictor.predict(request), inputs_of(predictor, request)
    dollars = predict_ranges(predictor.price, predictor.nights, predictor.ranges, inputs)
    eur_per_usd = json.loads(CURRENCY.read_text(encoding="utf-8"))["eur_per_usd"]
    for end in ("low", "likely", "high"):
        assert getattr(answer.rate, end) == pytest.approx(dollars["rate"][end].iloc[0] * eur_per_usd)
        assert getattr(answer.income, end) == pytest.approx(dollars["income"][end].iloc[0] * eur_per_usd)
        assert getattr(answer.nights, end) == pytest.approx(dollars["nights"][end].iloc[0])
    median = predictor.price.baseline.loc[("centre", 2), "rate_usd"]
    assert answer.baseline_rate == pytest.approx(median * eur_per_usd)
    assert inputs["cleaning_fee_usd"].iloc[0] == pytest.approx(8 / eur_per_usd)


def test_the_inputs_are_made_as_for_training(predictor):
    """The same flat, once through ml/features.py and once as the form sends it."""
    listed = [features.AMENITIES[number] for number in (0, 3, 14)]
    pin = {"lat": 41.3402, "lng": 19.8011}
    eur_per_usd = predictor.eur_per_usd
    row = {
        "flat_id": "made-up",
        **{"source": "s", "country": "Albania", "city": "Tirana", "is_tirana": True, **pin},
        **{"rate_usd": 1.0, "nights_share": 0.5, "income_usd": 1.0},
        **{"bedrooms": 2, "guests": 5, "beds": 3, "baths": 1.5, "amenities": ", ".join(listed)},
        **{"min_nights": 3, "instant_book": None, "professional_management": False},
        "cleaning_fee_usd": 20 / eur_per_usd,
    }
    # The second flat lists every amenity, because describe() refuses names that no flat has.
    other = {**row, "lat": 41.33, "amenities": ", ".join(features.AMENITIES)}
    table, lists = features.describe(pd.DataFrame([row, other]), features.read_places(), read_zones())
    sent = {
        **{"bedrooms": 2, "guests": 5, "beds": 3, "baths": 1.5, "min_nights": 3, "cleaning_fee": 20},
        "professional_management": False,
        "amenities": [features.column_name("amenity", name).removeprefix("amenity_") for name in listed],
    }
    found = inputs_of(predictor, schemas.FlatAtPin(flat=schemas.Flat(**sent), pin=schemas.Pin(**pin)))
    inputs = [name for name in [*lists["every_city"], *lists["tirana_only"]] if name != "distance_relative"]
    pd.testing.assert_frame_equal(found[inputs], table.loc[[0], inputs], check_dtype=False)
    assert found["distance_relative"].iloc[0] == found["distance_km"].iloc[0] / predictor.price.typical_km


@pytest.mark.parametrize(
    "flat",
    [
        {},
        {"bedrooms": 0, "guests": 1, "beds": 1, "baths": 0.5, "amenities": []},
        {"bedrooms": 6, "guests": 16, "beds": 16, "baths": 6, "amenities": names(schemas.Amenity)},
        {"min_nights": None, "cleaning_fee": None},
    ],
)
def test_the_months_match_the_yearly_income_on_the_card(client, flat):
    """Income within one euro, and the average of the nights over the days of the year."""
    year, answer = ask(client, flat), ask_season(client, flat)
    schemas.SeasonAnswer.model_validate(answer)
    assert answer["example"] is False
    assert (answer["model_version"], answer["data_date"]) == (year["model_version"], year["data_date"])
    months = answer["months"]
    income = {month["month"]: month["income"]["likely"] for month in months}
    booked = [month["nights"]["likely"] * DAYS[month["month"]] for month in months]
    assert sum(income.values()) == pytest.approx(year["income"]["likely"], abs=1)
    assert sum(booked) / 365 == pytest.approx(year["nights"]["likely"], abs=1e-6)
    for month, nights in zip(months, booked, strict=True):
        assert month["income"]["likely"] == pytest.approx(nights * month["rate"]["likely"])
    for season, numbers in SEASONS.items():
        assert answer[f"{season}_income"]["likely"] == pytest.approx(sum(income[n] for n in numbers))


@pytest.mark.parametrize(
    ("flat", "number"),
    [
        ({"bedrooms": 0, "guests": 2, "beds": 1, "baths": 1, "amenities": ["wifi"]}, 1),
        ({"bedrooms": 1, "guests": 4, "beds": 2, "baths": 1, "amenities": names(schemas.Amenity)[:18]}, 2),
        ({"bedrooms": 3, "guests": 8, "beds": 5, "baths": 2, "amenities": names(schemas.Amenity)[:14]}, 3),
    ],
)
def test_a_flat_competes_with_the_group_its_details_fit(client, flat, number):
    """The figures are those of models/validation.json."""
    answer = ask_segment(client, flat)
    schemas.SegmentAnswer.model_validate(answer)
    assert answer["example"] is False
    assert (answer["name"], answer["description"]) == NAMES[number]
    market = json.loads(VALIDATION.read_text(encoding="utf-8"))["market"]
    group = market["groups"][number - 1]
    assert answer["size"] == group["flats"]
    assert answer["typical_rate"] == pytest.approx(group["tirana"]["rate_eur"], abs=0.051)
    assert answer["typical_stay"] == pytest.approx(group["stay_nights"], abs=0.051)


def test_a_small_flat_at_the_square_competes_with_small_flats(client, predictor):
    """None of our flats is that close, and there the distance alone once made it a large and dear one."""
    flat = {"bedrooms": 1, "guests": 4, "beds": 1, "baths": 1, "amenities": names(schemas.Amenity)[:18]}
    cell = h3.latlng_to_cell(*PIN.values(), H3_RESOLUTION)
    for place in (
        PIN,
        *(dict(zip(PIN, h3.cell_to_latlng(near), strict=True)) for near in h3.grid_disk(cell)),
    ):
        assert ask_segment(client, flat, pin=place)["name"] == NAMES[2][0]


def test_the_price_in_euros_counts_for_the_group(client):
    """The same flat competes with others once it is dear enough."""
    prices = [ask_segment(client, rate=rate)["typical_rate"] for rate in (15, 400)]
    assert prices[0] < prices[1]


@pytest.mark.parametrize("change", [{"rate": 0}, {"rate": None}, {"purchase_price": 90000}])
def test_the_group_needs_a_price_and_nothing_private(client, change):
    response = client.post("/segment", json=ASKED | {"rate": 55} | change)
    assert response.status_code == 422
    assert (response.json()["code"], response.json()["field"]) == ("invalid_input", next(iter(change)))


def test_a_group_without_a_known_stay_says_so(predictor, monkeypatch):
    about = predictor.groups.about.assign(typical_stay=np.nan)
    monkeypatch.setattr(predictor, "groups", replace(predictor.groups, about=about))
    request = schemas.SegmentRequest.model_validate(ASKED | {"rate": 55})
    assert predictor.segment(request).typical_stay is None


def test_map_and_year_name_the_same_summer_as_the_months_show(client):
    """One number for all of Tirana, from the same flats as the pattern of the months."""
    year = ask_season(client)
    summer = year["usual_summer"]
    assert summer == ask_map(client)["usual_summer"]
    found = json.loads(VALIDATION.read_text(encoding="utf-8"))["rhythm"]["summer_share"]
    assert summer["share"] == found["tirana"]["summer_share_percent"]["value"] / 100
    assert summer["even_year"] == pytest.approx(92 / 365, abs=0.001)
    booked = {m["month"]: m["nights"]["likely"] * DAYS[m["month"]] for m in year["months"]}
    shown = sum(booked[month] for month in SEASONS["summer"]) / sum(booked.values())
    assert shown == pytest.approx(summer["share"], abs=0.001)


def test_the_area_describes_the_hexagon_and_not_the_pin(client, predictor):
    cell = h3.latlng_to_cell(*PIN.values(), H3_RESOLUTION)
    lat, lng = h3.cell_to_latlng(cell)
    middle = ask(client, pin={"lat": lat, "lng": lng})["area"]
    assert middle == ask(client)["area"]
    scores = json.loads(VALIDATION.read_text(encoding="utf-8"))["price_tirana"]["versions"]
    shipped = scores["other_cities_tuned"]
    assert middle["cell"] == cell
    assert middle["typical_error"] == shipped["zones"]["centre"]["rate_error_percent"] / 100
    assert middle["typical_error_city"] == shipped["rate_error_percent"]["value"] / 100
    assert middle["evidence"] == predictor.hexagons.loc[cell, "evidence"]


def test_uncertain_means_fewer_than_ten_real_flats(predictor):
    for cell, evidence in predictor.hexagons["evidence"].items():
        assert predictor.area(cell)["uncertain"] == (evidence < 10)


def test_every_pin_on_the_map_has_a_counted_hexagon(predictor):
    limits = schemas.Pin.model_json_schema()["properties"]
    sides = [np.linspace(limits[name]["minimum"], limits[name]["maximum"], 80) for name in ("lat", "lng")]
    assert {h3.latlng_to_cell(lat, lng, H3_RESOLUTION) for lat in sides[0] for lng in sides[1]} == set(
        predictor.hexagons.index
    )


def test_only_flats_within_a_kilometre_of_the_centre_count():
    cell = h3.latlng_to_cell(*PIN.values(), H3_RESOLUTION)
    lat, lng = h3.cell_to_latlng(cell)
    degree = 111.195  # kilometres per degree of latitude
    near, far = lat + 0.99 / degree, lat - 1.01 / degree
    places, zones = features.read_places(), read_zones()
    for inside, uncertain in ((9, True), (10, False)):
        flats = pd.DataFrame({"lat": [near] * inside + [far] * 3, "lng": lng})
        row = describe_cells([cell], flats, places, zones, 0.8).iloc[0]
        assert (row["cell"], row["evidence"], row["uncertain"]) == (cell, inside, uncertain)
    assert cell in cells_of_the_map()


def test_the_map_is_live_and_shows_every_hexagon_with_its_centre_on_it(client):
    answer = ask_map(client)
    schemas.GridAnswer.model_validate(answer)
    example = json.loads((main.EXAMPLES / "predict-grid.json").read_text(encoding="utf-8"))
    cells = [cell["cell"] for cell in answer["cells"]]
    assert answer["example"] is False
    assert len(cells) == len(set(cells))
    assert set(cells) == {cell["cell"] for cell in example["cells"]}  # test_examples.py checks these


@pytest.mark.parametrize(
    "flat",
    [{}, {"bedrooms": 0, "min_nights": None, "cleaning_fee": None, "amenities": []}, {"bedrooms": 6}],
)
def test_map_and_simulator_agree_in_every_hexagon(predictor, flat):
    """The same flat at the centre of a hexagon gets the same figures and facts from both answers."""
    flat = schemas.Flat.model_validate(asked(flat)["flat"])
    grid = predictor.predict_grid(schemas.GridRequest(flat=flat))
    for cell in grid.cells[::6]:
        lat, lng = h3.cell_to_latlng(cell.cell)
        alone = predictor.predict(schemas.FlatAtPin(flat=flat, pin=schemas.Pin(lat=lat, lng=lng)))
        for name in ("rate", "nights", "income"):
            here, there = getattr(cell, name).model_dump(), getattr(alone, name).model_dump()
            assert here == pytest.approx(there, rel=1e-9, abs=1e-9)
        assert cell.model_dump(include=set(schemas.AreaFacts.model_fields)) == alone.area.model_dump()


@pytest.mark.parametrize("bedrooms", range(7))
def test_the_typical_rent_is_the_rent_estimate_without_size_or_features(client, bedrooms):
    estimator, types = RentEstimator(), names(schemas.RentType)
    for cell in ask_map(client, {"bedrooms": bedrooms})["cells"]:
        if bedrooms >= 4:
            assert cell["typical_rent"] is None
            continue
        lat, lng = h3.cell_to_latlng(cell["cell"])
        request = {"type": types[bedrooms], "m2": None, "pin": {"lat": lat, "lng": lng}, "features": []}
        rent = estimator.estimate(schemas.RentRequest.model_validate(request)).rent.likely
        assert cell["typical_rent"] == pytest.approx(rent)


def test_the_dots_are_rounded_positions_and_nothing_else(client):
    answer = ask_map(client)
    learned = answer["learned_from"]
    assert all(set(dot) == {"lat", "lng"} for dot in answer["flats"])
    assert learned == {"tirana_flats": 123, "other_city_flats": 68183, "other_cities": 361}
    assert len(answer["flats"]) == 257


def test_the_order_of_the_dots_says_nothing_about_a_flat():
    flats = pd.DataFrame({"lat": [41.33456, 41.32044, 41.3345], "lng": [19.81, 19.82, 19.80049], "id": 1})
    shuffled = rounded_positions(flats.iloc[[2, 0, 1]])
    assert shuffled.to_dict("list") == {"lat": [41.32, 41.334, 41.335], "lng": [19.82, 19.8, 19.81]}
    pd.testing.assert_frame_equal(shuffled, rounded_positions(flats))


def test_the_map_is_predicted_in_one_batch(predictor, monkeypatch):
    asked_for = []

    def count(price, nights, ranges, flats):
        asked_for.append(len(flats))
        return predict_ranges(price, nights, ranges, flats)

    monkeypatch.setattr(predict, "predict_ranges", count)
    predictor.predict_grid(schemas.GridRequest(flat=ASKED["flat"]))
    assert asked_for == [67]


def test_the_map_takes_a_flat_and_nothing_else(client):
    for extra, field in (({"pin": PIN}, "pin"), ({"flat": {**ASKED["flat"], "guests": 0}}, "flat.guests")):
        response = client.post("/predict-grid", json={"flat": ASKED["flat"], **extra})
        assert response.status_code == 422
        assert (response.json()["code"], response.json()["field"]) == ("invalid_input", field)


@pytest.mark.parametrize(
    ("pin", "field"),
    [
        ({"lat": 41.3231, "lng": 19.4414}, "pin.lng"),  # Durrës
        ({"lat": 41.2899}, "pin.lat"),  # just south of the drawn map
        ({"lng": 19.8611}, "pin.lng"),  # just east of it
    ],
)
def test_pins_outside_the_city_are_refused(client, pin, field):
    response = client.post("/predict", json=asked(pin=pin))
    assert response.status_code == 422
    assert (response.json()["code"], response.json()["field"]) == ("invalid_input", field)


@pytest.mark.parametrize(
    ("flat", "field"),
    [
        ({"bedrooms": 7}, "flat.bedrooms"),
        ({"baths": 1.3}, "flat.baths"),
        ({"amenities": ["wifi", "wifi"]}, "flat.amenities"),
        ({"amenities": ["helipad"]}, "flat.amenities.0"),
        ({"purchase_price": 90000}, "flat.purchase_price"),
    ],
)
def test_bad_input_names_the_field(client, flat, field):
    response = client.post("/predict", json=asked(flat))
    assert response.status_code == 422
    assert (response.json()["code"], response.json()["field"]) == ("invalid_input", field)


def test_it_loads_without_listing_data_and_never_trains(root, monkeypatch):
    def refuse(*_, **__):
        raise AssertionError("a model was trained")

    monkeypatch.setattr(Pipeline, "fit", refuse)
    request = schemas.FlatAtPin.model_validate(ASKED)
    assert Predictor(root).predict(request) == get_predictor().predict(request)
    assert Predictor(root).season(request) == get_predictor().season(request)
    priced = schemas.SegmentRequest.model_validate(ASKED | {"rate": 55})
    assert Predictor(root).segment(priced) == get_predictor().segment(priced)


@pytest.mark.parametrize("file", SAVED)
def test_a_wrong_fingerprint_is_refused_before_anything_is_loaded(root, monkeypatch, file):
    def refuse(*_):
        raise AssertionError("a file was loaded")

    monkeypatch.setattr(predict.joblib, "load", refuse)
    with (root / MODELS / file).open("ab") as saved:
        saved.write(b"x")
    with pytest.raises(WrongModels, match=f"{file}.*SHA-256"):
        Predictor(root)


def test_another_scikit_learn_is_refused(root):
    manifest = json.loads((root / MANIFEST).read_text(encoding="utf-8"))
    (root / MANIFEST).write_text(json.dumps({**manifest, "scikit_learn_version": "0.1"}), encoding="utf-8")
    with pytest.raises(WrongModels, match="scikit-learn 0.1.*requirements.txt"):
        Predictor(root)


@pytest.mark.parametrize("path", PATHS)
def test_a_missing_file_is_named(root, path):
    (root / path).unlink()
    with pytest.raises(WrongModels, match=f"{path.name} is missing"):
        Predictor(root)


def test_the_service_does_not_start_with_the_wrong_models(root, monkeypatch):
    (root / MODELS / FILES["price"]).write_bytes(b"something else")
    monkeypatch.setattr(main, "ROOT", root)
    get_predictor.cache_clear()
    try:
        with pytest.raises(WrongModels, match="model.joblib"), TestClient(app):
            pass
    finally:
        get_predictor.cache_clear()


def test_the_version_is_short_but_says_if_the_code_differed(predictor):
    assert short_version("8bfaa210ec183145") == "8bfaa21"
    assert short_version("8bfaa210ec183145-changed") == "8bfaa21-changed"
    assert short_version("unknown") == "unknown"
    assert isinstance(predictor.data_date, date)


@pytest.mark.skipif("CI" in os.environ, reason="the limit is for our laptops, GitHub's computers are slower")
@pytest.mark.parametrize(("send", "seconds"), [(ask, 0.5), (ask_season, 0.5), (ask_map, 1.0)])
def test_an_answer_is_fast(client, send, seconds):
    send(client)
    times = []
    for guests in range(1, 6):
        start = perf_counter()
        send(client, {"guests": guests})
        times.append(perf_counter() - start)
    assert sorted(times)[2] < seconds  # the middle one, because the laptop may be busy for a moment


@pytest.mark.skipif("CI" in os.environ, reason="the limit is for our laptops, GitHub's computers are slower")
def test_questions_asked_at_once_do_not_slow_each_other_down(client):
    """The Simulator asks for the prediction and the months together. With a thread per processor for each
    question, these eight took more than five seconds."""
    questions = [(send, {"guests": guests}) for guests in range(1, 5) for send in (ask, ask_season)]
    start = perf_counter()
    with ThreadPoolExecutor(len(questions)) as pool:
        together = list(pool.map(lambda question: question[0](client, question[1]), questions))
    assert perf_counter() - start < 2
    assert together == [send(client, flat) for send, flat in questions]
