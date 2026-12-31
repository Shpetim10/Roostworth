import pytest
from fastapi.testclient import TestClient

from api.main import app, get_predictor
from api.schemas import ApiError
from tests.test_schemas import FLAT, PIN

client = TestClient(app)


def test_health():
    assert client.get("/health").json()["status"] == "ok"


@pytest.mark.parametrize(
    ("change", "field"),
    [({"flat": {**FLAT, "guests": 99}}, "flat.guests"), ({"pin": {"lat": 0, "lng": 0}}, "pin.lat")],
)
def test_bad_input_is_named_but_not_repeated(change, field):
    response = client.post("/predict", json={"flat": FLAT, "pin": PIN, **change})
    assert response.status_code == 422
    assert set(response.json()) == {"code", "message", "field"}
    assert response.json()["code"] == "invalid_input"
    assert response.json()["field"] == field
    assert "99" not in response.text


def test_text_that_is_not_json_names_no_field():
    response = client.post("/predict", content="{", headers={"content-type": "application/json"})
    assert response.status_code == 422
    answer = ApiError.model_validate(response.json())
    assert (answer.code, answer.field) == ("invalid_input", None)


def test_a_crash_answers_as_the_contract_says_without_details():
    def broken():
        raise RuntimeError("internal detail")

    app.dependency_overrides[get_predictor] = broken
    try:
        response = TestClient(app, raise_server_exceptions=False).get("/health")
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 500
    assert ApiError.model_validate(response.json()).code == "service_error"
    assert "internal detail" not in response.text
