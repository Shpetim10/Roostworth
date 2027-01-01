"""For all tests."""

import httpx
import pytest


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    """No test may reach the internet, even with a key in .env. FastAPI's test client does not need it."""

    def refuse(*_):
        raise AssertionError("a test tried to use the network")

    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", refuse)
    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", refuse)
