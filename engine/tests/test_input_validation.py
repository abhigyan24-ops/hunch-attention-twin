"""Bad input is refused with a 422 instead of crashing a route or poisoning the model."""

import io
import json
import math
import urllib.request

import pytest
from fastapi.testclient import TestClient

from engine.twin.api.app import app, db
from engine.twin.api.security import TWIN_TOKEN

HEADERS = {"X-Twin-Token": TWIN_TOKEN, "Content-Type": "application/json"}


@pytest.fixture
def client():
    return TestClient(app, base_url="http://127.0.0.1")


def post(client, path, body):
    return client.post(path, content=body if isinstance(body, str) else json.dumps(body), headers=HEADERS)


ROW = [0.1] * 12


@pytest.mark.parametrize(
    "path, body",
    [
        ("/ingest/batch", {"client_send_ts": 1, "notifications": [{}]}),
        ("/ingest/batch", {"client_send_ts": 1, "events": [{"ts": "x"}]}),
        ("/ingest/batch", {"client_send_ts": 1, "events": [{"ts": None}]}),
        ("/ingest/batch", {"client_send_ts": 1, "input_summaries": [{"window_start": "x"}]}),
        ("/ingest/batch", {"client_send_ts": 1, "notifications": [{"notif_id": "a", "post_time": 1, "urgency_score": "x"}]}),
        ("/decide", {"notification": {"urgency_score": "x"}}),
        ("/v1/ml/sync-weights", {"weights": ROW, "thetas": [[1]], "counts": [[1]]}),
        ("/v1/ml/sync-weights", json.dumps({"weights": [math.nan] + ROW[1:]})),
        ("/v1/ml/sync-weights", {"weights": [1e308] + ROW[1:]}),
        ("/v1/ml/record-outcome", {"features": [1, 2]}),
        ("/v1/ml/record-outcome", {"context": {"hour_of_day": "x"}}),
        ("/v1/insights/activity-bucket", {"bucket_start_ts": 10**20}),
        ("/v1/insights/focus-streak", {"streak_id": "a", "started_at_ts": 10**20, "ended_at_ts": 1, "duration_minutes": 1}),
        ("/v1/flow/study-mode", {"durationMinutes": 10**18}),
    ],
)
def test_bad_input_is_refused(client, path, body):
    assert post(client, path, body).status_code == 422


def test_bad_item_stores_nothing_from_the_batch(client):
    before = db.get_event_count()
    body = {"client_send_ts": 1, "events": [{"ts": 1, "event_type": "a"}], "notifications": [{}]}
    assert post(client, "/ingest/batch", body).status_code == 422
    assert db.get_event_count() == before


def test_error_reply_does_not_repeat_the_input(client):
    response = post(client, "/v1/insights/activity-bucket", {"bucket_start_ts": "private-text"})
    assert response.status_code == 422
    assert "private-text" not in response.text


def test_release_with_empty_notes_is_still_reported(client, monkeypatch):
    release = json.dumps({"tag_name": "v99.0.0", "html_url": "https://example.invalid/r", "body": None}).encode()

    class Reply(io.BytesIO):
        status = 200

    monkeypatch.setattr(urllib.request, "urlopen", lambda *args, **kwargs: Reply(release))
    response = client.get("/v1/system/update-check?force=true", headers=HEADERS)
    assert response.json()["latestVersion"] == "v99.0.0"


def test_desk_item_sent_twice_is_stored_once(client):
    body = {"client_id": "00000000-0000-4000-8000-0000000000aa", "content": "https://example.invalid/later"}
    first = post(client, "/v1/flow/share-to-desk", body).json()["id"]
    post(client, "/v1/flow/shared-desk-items/consume", {"id": first})
    assert post(client, "/v1/flow/share-to-desk", body).json()["id"] == first
    waiting = client.get("/v1/flow/shared-desk-items", headers=HEADERS).json()["items"]
    assert all(item["id"] != first for item in waiting)
