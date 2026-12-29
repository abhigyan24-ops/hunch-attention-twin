"""The engine must refuse callers without the token, web pages and unknown host names."""

import sys

import pytest
from fastapi.testclient import TestClient

from engine.twin.api import security
from engine.twin.api.app import app

PUBLIC = {"/health", "/v1/health"}
AUTH = {"X-Hunch-Token": security.TWIN_TOKEN}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv("HUNCH_DEV_NO_AUTH", raising=False)
    return TestClient(app, base_url="http://127.0.0.1:8765")


def _routes():
    # The schema lists routes from included routers too; app.routes no longer does.
    for path, operations in app.openapi()["paths"].items():
        for method in operations:
            yield method.upper(), path


@pytest.mark.parametrize("method,path", sorted(r for r in _routes() if r[1] not in PUBLIC))
def test_every_route_needs_the_token(client, method, path):
    status = client.request(method, path.replace("{notif_id}", "x")).status_code
    # Vault routes answer 503 when no strong token is configured. Neither runs the route.
    assert status in ({401, 503} if path.startswith("/v1/vault") else {401})


def test_health_is_open_and_the_token_is_accepted(client):
    assert client.get("/v1/health").status_code == 200
    assert client.get("/policy/cache", headers=AUTH).status_code == 200
    assert client.get("/policy/cache", headers={"Authorization": f"Bearer {security.TWIN_TOKEN}"}).status_code == 200
    assert client.get("/policy/cache", headers={"X-Hunch-Token": "wrong"}).status_code == 401
    assert client.get(f"/policy/cache?token={security.TWIN_TOKEN}").status_code == 401


@pytest.mark.parametrize("origin", ["https://evil.example", "http://localhost:3000", "null", "file://"])
def test_web_pages_cannot_reach_a_route_even_with_the_token(client, origin):
    for path in ("/reset", "/v1/privacy/forget-today", "/v1/telemetry/prune"):
        assert client.post(path, headers={**AUTH, "Origin": origin}).status_code == 403


def test_extension_origins_still_need_the_token(client):
    origin = {"Origin": "chrome-extension://" + "a" * 32}
    assert client.get("/policy/cache", headers=origin).status_code == 401
    assert client.get("/policy/cache", headers={**origin, **AUTH}).status_code == 200


def test_rebound_host_names_are_refused(client):
    for host in ("evil.example", "evil.example:8765", "127.0.0.1.evil.example", ""):
        assert client.get("/v1/health", headers={"Host": host}).status_code == 403
    for host in ("127.0.0.1:8765", "localhost:8765", "[::1]:8765", "192.168.1.10:8765"):
        assert client.get("/v1/health", headers={"Host": host}).status_code == 200


def test_a_missing_token_is_replaced_by_a_random_one(monkeypatch):
    monkeypatch.delenv("TWIN_TOKEN", raising=False)
    first, second = security._load_token(), security._load_token()
    assert len(first) >= 32 and first != second


def test_wind_down_stays_off_without_a_real_schedule(client, monkeypatch):
    # The package also exports the FastAPI object as `app`, so look the module up by name.
    monkeypatch.setattr(sys.modules["engine.twin.api.app"], "_circadian_state", None)
    assert client.get("/v1/wellbeing/circadian", headers=AUTH).json()["windDownActive"] is False
