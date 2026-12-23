from fastapi.testclient import TestClient

from api.main import app

client = TestClient(app)


def test_health():
    assert client.get("/health").json()["status"] == "ok"


def test_stub_says_it_is_not_built():
    response = client.post("/predict", json={})
    assert response.status_code == 501
    assert response.json()["code"] == "not_built"
