"""The most similar real flats, on a made-up table. The real one is not in Git."""

import json

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from api import main, schemas
from api.main import app, get_predictor, get_similar_flats
from ml import similar, split
from ml.contract import TEST_CELLS
from ml.features import AMENITY_COLUMNS, FEATURES
from ml.load import SOURCES
from ml.similar import SimilarFlats
from tests.test_schemas import FLAT, PIN, names

TUNING = 40
FACTOR = 1.5  # for the older prices, those of the source "wide"


def made_up_flats():
    """Forty flats of the tuning half, then the same forty in the test half with another price."""
    random = np.random.default_rng(5)
    bedrooms = random.integers(0, 4, TUNING)
    half = pd.DataFrame(
        {
            "is_tirana": True,
            "source": np.where(np.arange(TUNING) % 2, "wide", "tirana-file"),
            "lat": random.uniform(41.31, 41.34, TUNING),
            "lng": random.uniform(19.79, 19.84, TUNING),
            "bedrooms": bedrooms.astype(float),
            "guests": bedrooms * 2.0 + 2,
            "beds": bedrooms + random.integers(1, 3, TUNING).astype(float),
            "baths": random.choice([1.0, 1.5, 2.0], TUNING),
            "min_nights": random.integers(1, 5, TUNING).astype(float),
            "cleaning_fee_usd": random.integers(0, 30, TUNING).astype(float),
            **{name: random.integers(0, 2, TUNING).astype(float) for name in AMENITY_COLUMNS},
            "rate_usd": 40.0 + np.arange(TUNING),
            "nights_share": random.uniform(0.05, 0.9, TUNING),
        }
    )
    half["income_usd"] = half["rate_usd"] * half["nights_share"] * 365
    both = pd.concat(
        [half.assign(cell="open"), half.assign(cell="closed", rate_usd=9999.0)], ignore_index=True
    )
    return both.assign(flat_id=[f"secret-{number}" for number in range(len(both))])


def write(root, flats):
    contents = {
        TEST_CELLS: ["closed"],
        split.PRICE_FACTOR: {"factor": FACTOR},
        SOURCES: [{"id": "wide", "city": None}, {"id": "tirana-file", "city": "Tirana"}],
    }
    for path, content in contents.items():
        (root / path).parent.mkdir(parents=True, exist_ok=True)
        (root / path).write_text(json.dumps(content), encoding="utf-8")
    flats.to_parquet(root / FEATURES, index=False)
    return SimilarFlats(root)


@pytest.fixture
def client(tmp_path):
    app.dependency_overrides[get_similar_flats] = lambda: found
    found = write(tmp_path, made_up_flats())
    yield TestClient(app)
    app.dependency_overrides.clear()


def ask(client, flat=None, pin=None):
    response = client.post("/similar", json={"flat": flat or FLAT, "pin": pin or PIN})
    assert response.status_code == 200
    return response.json()


def as_sent(row):
    """A flat of the table as the form would send it, with its pin."""
    flat = {
        **{name: int(row[name]) for name in ("bedrooms", "guests", "beds", "min_nights")},
        "baths": row["baths"],
        "amenities": [name.removeprefix("amenity_") for name in AMENITY_COLUMNS if row[name]],
        "professional_management": None,
        "cleaning_fee": row["cleaning_fee_usd"] * get_predictor().eur_per_usd,
    }
    return flat, {"lat": row["lat"], "lng": row["lng"]}


def test_a_flat_with_the_details_of_a_training_flat_finds_it_first(client):
    for number, row in made_up_flats().head(TUNING).iterrows():
        first = ask(client, *as_sent(row))["flats"][0]
        rate = row["rate_usd"] * (FACTOR if number % 2 else 1) * get_predictor().eur_per_usd
        assert first["rate"] == pytest.approx(rate)
        assert first["nights"] == pytest.approx(row["nights_share"])
        assert (first["bedrooms"], first["guests"]) == (row["bedrooms"], row["guests"])
        assert first["distance"] < 0.08  # only the rounding of the position


def test_the_answer_is_live_and_fits_the_contract(client):
    answer = ask(client)
    schemas.SimilarAnswer.model_validate(answer)
    assert answer["example"] is False
    assert answer["model_version"] == get_predictor().version
    assert len(answer["flats"]) == 15


def test_no_flat_of_the_test_half_is_shown(client):
    """The made-up test half has the same flats for 9,999 dollars."""
    for bedrooms in range(4):
        rates = [flat["rate"] for flat in ask(client, {**FLAT, "bedrooms": bedrooms})["flats"]]
        assert max(rates) < 200


def test_neither_an_id_nor_the_exact_position_leaves_the_service(client, tmp_path):
    text = json.dumps(ask(client))
    assert "secret" not in text
    kept = SimilarFlats(tmp_path).flats
    assert "flat_id" not in kept
    assert (kept[["lat", "lng"]] == kept[["lat", "lng"]].round(3)).all(axis=None)


def test_the_distance_leads_to_the_rounded_position_only(client):
    """From a pin on the rounded position it is zero, although the flat is up to 70 m away."""
    row = made_up_flats().iloc[0]
    flat, _ = as_sent(row)
    first = ask(client, flat, {"lat": round(row["lat"], 3), "lng": round(row["lng"], 3)})["flats"][0]
    assert first["distance"] == pytest.approx(0, abs=1e-6)


def test_among_equal_flats_the_nearer_comes_first(tmp_path):
    flats = made_up_flats()
    same = [name for name in flats if name not in ("lat", "lng", "flat_id", "cell", "rate_usd", "income_usd")]
    flats[same] = flats[same].iloc[0].to_list()
    # One flat has to differ, or no input would have a typical difference.
    varied = [*similar.NUMBERS, *similar.AMENITIES]
    flats.loc[1, varied] = flats.loc[1, varied] + 5
    found = write(tmp_path, flats)
    request = schemas.FlatAtPin(flat=as_sent(flats.iloc[0])[0], pin=PIN)
    distances = [flat.distance for flat in found.answer(request, get_predictor()).flats]
    assert distances == sorted(distances)


def test_bedrooms_count_more_than_any_other_detail(tmp_path):
    """One typical difference in bedrooms puts a flat behind one with two typical differences elsewhere."""
    flats = made_up_flats()
    flat, pin = as_sent(flats.iloc[0])
    flats.loc[1 : TUNING - 1, "guests"] = 16.0  # far from the others, so nothing else comes close
    flats.loc[[1, 2]] = flats.loc[[0, 0]].to_numpy()
    typical = write(tmp_path, flats).typical
    flats.loc[1, "bedrooms"] += typical["bedrooms"]
    flats.loc[2, "beds"] += typical["beds"]
    flats.loc[2, "cleaning_fee_usd"] += typical["cleaning_fee_usd"]
    flats.loc[[0, 1, 2], "rate_usd"] = [50.0, 51.0, 52.0]
    flats["source"] = "tirana-file"  # one price level, so the prices name the flats
    answer = write(tmp_path, flats).answer(schemas.FlatAtPin(flat=flat, pin=pin), get_predictor())
    rates = [similar_flat.rate / get_predictor().eur_per_usd for similar_flat in answer.flats]
    assert rates[:3] == pytest.approx([50, 52, 51])


def test_prices_and_nights_do_not_choose_the_flats(client, tmp_path):
    before = [flat["position"] for flat in ask(client)["flats"]]
    flats = made_up_flats()
    other = flats.assign(rate_usd=flats["rate_usd"][::-1].to_numpy(), nights_share=0.5)
    request = schemas.FlatAtPin(flat=FLAT, pin=PIN)
    after = write(tmp_path, other).answer(request, get_predictor()).flats
    assert [flat.position.model_dump() for flat in after] == before


def test_an_unknown_detail_counts_as_a_typical_difference(tmp_path):
    """A flat with two unknown details stays in the list, behind a flat of the same size and before one that
    differs more. Details the user left empty change nothing."""
    flats = made_up_flats()
    flat, pin = as_sent(flats.iloc[0])
    flats.loc[1 : TUNING - 1, "guests"] = 16.0  # far from the others, so nothing else comes close
    flats.loc[1] = flats.loc[0]  # known and the same
    flats.loc[0, ["bedrooms", "guests"]] = np.nan
    found = write(tmp_path, flats)
    for sent in (flat, {**flat, "min_nights": None, "cleaning_fee": None}):
        answer = found.answer(schemas.FlatAtPin(flat=sent, pin=pin), get_predictor())
        sizes = [(similar_flat.bedrooms, similar_flat.guests) for similar_flat in answer.flats]
        assert sizes[:2] == [(flat["bedrooms"], flat["guests"]), (None, None)]
        assert (None, None) not in sizes[2:]


def test_without_the_listing_data_only_this_endpoint_has_no_answer(tmp_path, monkeypatch):
    predictor = get_predictor()
    app.dependency_overrides[get_predictor] = lambda: predictor
    monkeypatch.setattr(main, "ROOT", tmp_path)
    get_similar_flats.cache_clear()
    client = TestClient(app)
    try:
        response = client.post("/similar", json={"flat": FLAT, "pin": PIN})
        assert response.status_code == 503
        assert response.json()["code"] == "not_built"
        assert "features.parquet is missing" in response.json()["message"]
        assert client.get("/health").status_code == 200
        write(tmp_path, made_up_flats())  # the data arrives, without a new start
        assert len(ask(client)["flats"]) == 15
    finally:
        app.dependency_overrides.clear()
        get_similar_flats.cache_clear()


def test_bad_input_names_the_field(client):
    for change, field in (({"guests": 0}, "flat.guests"), ({"purchase_price": 1}, "flat.purchase_price")):
        response = client.post("/similar", json={"flat": {**FLAT, **change}, "pin": PIN})
        assert response.status_code == 422
        assert (response.json()["code"], response.json()["field"]) == ("invalid_input", field)


def test_the_amenities_are_those_of_the_form():
    listed = {name.removeprefix("amenity_") for name in similar.AMENITIES}
    assert listed == set(names(schemas.Amenity))
