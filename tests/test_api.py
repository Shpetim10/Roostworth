import pytest
from fastapi.testclient import TestClient

from api.main import app
from tests.test_schemas import FLAT, PIN

client = TestClient(app)


def test_health():
    assert client.get("/health").json()["status"] == "ok"


def test_stub_says_it_is_not_built():
    response = client.post("/predict", json={"flat": FLAT, "pin": PIN})
    assert response.status_code == 501
    assert response.json()["code"] == "not_built"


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
