"""The rent formula and HTTP boundary, using only reference tables and isolated requests."""

import json
import shutil
from datetime import date
from math import prod
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from api.main import EXAMPLES, app, get_rent_estimator
from api.schemas import OPPOSITES, RentAnswer, RentRequest
from ml.rent import ADJUSTMENTS, NoRentEstimate, RentEstimator
from ml.zones import RENT_ZONES
from tests.test_schemas import FLAT, PIN


@pytest.fixture
def reference_root(tmp_path: Path) -> Path:
    """Copy only the published references, never listings or either half of Tirana."""
    for path in (RENT_ZONES, ADJUSTMENTS):
        destination = tmp_path / path
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, destination)
    return tmp_path


@pytest.fixture
def estimator(reference_root: Path) -> RentEstimator:
    return RentEstimator(reference_root)


@pytest.fixture
def client(estimator):
    app.dependency_overrides[get_rent_estimator] = lambda: estimator
    try:
        with TestClient(app) as connection:
            yield connection
    finally:
        del app.dependency_overrides[get_rent_estimator]


def request_in(estimator: RentEstimator, cluster: str = "B", **changes) -> RentRequest:
    """Place the pin exactly at an existing zone centre of the requested cluster."""
    zone = estimator.zones[estimator.zones["cluster"] == cluster].iloc[0]
    values = {
        "type": "2+1",
        "m2": None,
        "pin": {"lat": zone["lat"], "lng": zone["lng"]},
        "features": [],
    }
    return RentRequest.model_validate(values | changes)


@pytest.mark.parametrize(
    ("cluster", "m2", "features", "rounded_rent"),
    [
        ("B", 90, ["own_parking", "no_air_conditioning"], 903),
        ("D", 90, ["own_parking", "no_air_conditioning"], 690),
        ("B", 80, ["good_view", "no_elevator_floor_3_4"], 834),
    ],
)
def test_worked_examples(estimator, cluster, m2, features, rounded_rent):
    answer = estimator.estimate(request_in(estimator, cluster, m2=m2, features=features))
    assert answer.cluster == cluster
    assert round(answer.rent.likely) == rounded_rent
    assert answer.rent.likely != rounded_rent, "rounding belongs to the display layer"


def test_nearest_zone_and_its_cluster_base_are_used(estimator):
    # Mine Peza asks 870, but its cluster base is 805. The formula must use the latter.
    zone = estimator.zones[estimator.zones["zone"] == "Mine Peza"].iloc[0]
    request = request_in(estimator, pin={"lat": zone["lat"] + 0.00001, "lng": zone["lng"]})
    answer = estimator.estimate(request)
    assert answer.cluster == "A"
    assert answer.steps[0].rent == 805
    assert "Mine Peza" in answer.steps[0].label
    assert answer.rent.likely == pytest.approx(805 * 1.14)


def test_unlocated_zones_are_ignored(reference_root):
    zones = pd.read_csv(reference_root / RENT_ZONES, encoding="utf-8-sig")
    zones.loc[zones["zone"] == "Periferi", "cluster_base_eur"] = 1
    zones = zones.sort_values("zone", ascending=False)  # retain non-consecutive indices after dropping
    zones.to_csv(reference_root / RENT_ZONES, index=False)
    estimator = RentEstimator(reference_root)
    answer = estimator.estimate(request_in(estimator, "C"))
    assert answer.steps[0].rent == 660
    assert "Periferi" not in set(estimator.zones["zone"])
    assert all("Periferi" not in cluster.zones for cluster in answer.other_clusters)


@pytest.mark.parametrize(
    ("kind", "factor", "share"),
    [("studio", 0.61, 0.15), ("1+1", 0.87, 0.15), ("2+1", 1.14, 0.20), ("3+1", 1.52, 0.20)],
)
def test_missing_floor_area_and_ranges_for_every_supported_type(estimator, kind, factor, share):
    answer = estimator.estimate(request_in(estimator, type=kind))
    likely = 720 * factor
    assert answer.rent.likely == pytest.approx(likely)
    assert answer.rent.low == pytest.approx(likely * (1 - share))
    assert answer.rent.high == pytest.approx(likely * (1 + share))
    assert answer.steps[2].factor == 1


@pytest.mark.parametrize(("m2", "factor"), [(10, 0.85), (500, 1.15)])
def test_both_size_limits(estimator, m2, factor):
    answer = estimator.estimate(request_in(estimator, m2=m2))
    assert answer.steps[2].factor == factor
    assert answer.rent.likely == pytest.approx(720 * 1.14 * factor)


@pytest.mark.parametrize(
    ("features", "factor"),
    [
        (
            [
                "unfurnished",
                "needs_work",
                "one_bathroom_fewer",
                "built_before_1990s",
                "no_elevator_floor_5_up",
                "no_air_conditioning",
                "hardly_any_sun",
            ],
            0.70,
        ),
        (
            [
                "newly_renovated",
                "extra_bathroom",
                "under_5_years_old",
                "own_parking",
                "large_terrace",
                "good_view",
                "sunny_most_of_day",
            ],
            1.25,
        ),
    ],
)
def test_both_combined_feature_limits_and_the_explanation(estimator, features, factor):
    answer = estimator.estimate(request_in(estimator, features=features))
    assert answer.rent.likely == pytest.approx(720 * 1.14 * factor)
    assert "limited" in answer.steps[-1].label
    assert answer.steps[-1].rent == pytest.approx(answer.rent.likely)
    assert prod(step.factor for step in answer.steps) == pytest.approx(1.14 * factor)
    for previous, step in zip(answer.steps, answer.steps[1:], strict=False):
        assert step.rent == pytest.approx(previous.rent * step.factor)


def test_every_feature_uses_its_reference_factor(estimator):
    factors = estimator.adjustments["features"]
    for feature, factor in factors.items():
        answer = estimator.estimate(request_in(estimator, features=[feature]))
        assert answer.rent.likely == pytest.approx(720 * 1.14 * factor)


def test_other_clusters_keep_the_same_apartment_and_include_zone_names(estimator):
    answer = estimator.estimate(request_in(estimator, m2=90, features=["own_parking", "no_air_conditioning"]))
    assert [cluster.cluster for cluster in answer.other_clusters] == ["A", "C", "D", "E"]
    comparison = {cluster.cluster: cluster for cluster in answer.other_clusters}
    assert round(comparison["D"].rent.likely) == 690
    for cluster in answer.other_clusters:
        zones = estimator.zones[estimator.zones["cluster"] == cluster.cluster]
        assert cluster.zones == zones["zone"].tolist()
        ratio = zones["cluster_base_eur"].iloc[0] / 720
        for name in ("low", "likely", "high"):
            assert getattr(cluster.rent, name) == pytest.approx(getattr(answer.rent, name) * ratio)


def test_all_coefficients_limits_and_ranges_come_from_reference_files(reference_root):
    path = reference_root / ADJUSTMENTS
    settings = json.loads(path.read_text(encoding="utf-8"))
    settings["type_factor"]["2+1"] = 2
    settings["typical_m2"]["2+1"] = 320
    settings["size"].update(min=0.91, max=1.05)
    settings["features"].update(own_parking=1.4, no_air_conditioning=0.2)
    settings["features_combined"].update(min=0.9, max=1.1)
    settings["range"]["2+1"] = 0.3
    path.write_text(json.dumps(settings), encoding="utf-8")
    zones = pd.read_csv(reference_root / RENT_ZONES, encoding="utf-8-sig")
    zones.loc[zones["cluster"] == "B", "cluster_base_eur"] = 1000
    zones.to_csv(reference_root / RENT_ZONES, index=False)
    estimator = RentEstimator(reference_root)
    for m2, feature, expected in [
        (80, "own_parking", 2002),
        (80, "no_air_conditioning", 1638),
        (500, "own_parking", 2310),
    ]:
        answer = estimator.estimate(request_in(estimator, m2=m2, features=[feature]))
        assert answer.rent.likely == pytest.approx(expected)
        assert answer.rent.low == pytest.approx(expected * 0.7)
        assert answer.rent.high == pytest.approx(expected * 1.3)


def test_reference_metadata_is_real_deterministic_and_changes_with_the_tables(estimator, reference_root):
    request = request_in(estimator)
    answer = estimator.estimate(request)
    assert answer.example is False
    assert answer.data_date == date(2026, 11, 30)
    assert answer.model_version.startswith("rent-reference-")
    assert "Reference estimate" in answer.steps[0].label
    assert "published asking rents" in answer.steps[0].label
    assert answer == RentEstimator(reference_root).estimate(request)
    path = reference_root / ADJUSTMENTS
    settings = json.loads(path.read_text(encoding="utf-8"))
    settings["type_factor"]["2+1"] = 1.2
    path.write_text(json.dumps(settings), encoding="utf-8")
    assert RentEstimator(reference_root).version != answer.model_version


def test_larger_apartments_have_no_estimate(estimator):
    with pytest.raises(NoRentEstimate, match="enter a known monthly rent"):
        estimator.estimate(request_in(estimator, type="4+1 or larger"))


def test_api_returns_the_complete_unrounded_contract(client, estimator):
    request = request_in(estimator, m2=90, features=["own_parking", "no_air_conditioning"])
    response = client.post("/rent-estimate", json=request.model_dump())
    assert response.status_code == 200
    answer = RentAnswer.model_validate(response.json())
    assert answer == estimator.estimate(request)
    assert set(response.json()) == set(RentAnswer.model_fields)


def test_api_larger_apartments_use_the_existing_error_contract(client, estimator):
    request = request_in(estimator, type="4+1 or larger")
    response = client.post("/rent-estimate", json=request.model_dump())
    assert response.status_code == 422
    assert set(response.json()) == {"code", "message", "field"}
    assert response.json()["code"] == "no_estimate"
    assert response.json()["field"] == "type"
    assert "known monthly rent" in response.json()["message"]


@pytest.mark.parametrize(
    ("change", "field"),
    [
        ({"features": ["own_parking", "own_parking"]}, "features"),
        ({"features": ["helipad"]}, "features.0"),
        ({"m2": 0}, "m2"),
        ({"m2": 501}, "m2"),
        ({"pin": {"lat": 0, "lng": 0}}, "pin.lat"),
        ({"pin": {"lat": 41.28, "lng": 19.82}}, "pin.lat"),
        ({"type": "penthouse"}, "type"),
        ({"monthly_rent": 900}, "monthly_rent"),
    ],
)
def test_api_reuses_input_validation(client, estimator, change, field):
    sent = request_in(estimator).model_dump() | change
    response = client.post("/rent-estimate", json=sent)
    assert response.status_code == 422
    assert set(response.json()) == {"code", "message", "field"}
    assert response.json()["code"] == "invalid_input"
    assert response.json()["field"] == field


@pytest.mark.parametrize("pair", OPPOSITES)
def test_api_refuses_every_pair_of_conflicting_features(client, estimator, pair):
    sent = request_in(estimator).model_dump() | {"features": sorted(pair)}
    response = client.post("/rent-estimate", json=sent)
    assert response.status_code == 422
    assert response.json()["code"] == "invalid_input"
    assert "cannot both be true" in response.json()["message"]


def test_other_api_behaviour_is_preserved(client):
    assert client.get("/health").json() == {"status": "ok", "model_version": None, "data_date": None}
    response = client.post("/predict", json={"flat": FLAT, "pin": PIN})
    assert response.status_code == 200
    assert response.json() == json.loads((EXAMPLES / "predict.json").read_text(encoding="utf-8"))
    paths = client.get("/openapi.json").json()["paths"]
    route = paths["/rent-estimate"]["post"]
    assert "501" not in route["responses"]
    assert route["operationId"] == "endpoint_rent_estimate_post"
    assert "Reference estimate" in route["description"]


def test_default_reference_loading_does_not_depend_on_the_working_directory(monkeypatch, tmp_path):
    get_rent_estimator.cache_clear()
    monkeypatch.chdir(tmp_path)
    try:
        estimator = get_rent_estimator()
        assert estimator.estimate(request_in(estimator)).cluster == "B"
        assert get_rent_estimator() is estimator
    finally:
        get_rent_estimator.cache_clear()
