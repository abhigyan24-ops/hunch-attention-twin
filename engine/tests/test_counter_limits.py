"""A huge counter must be refused: once stored, adding it up overflows and the weekly summary fails for good."""
import pytest
from fastapi.testclient import TestClient

from twin.api.app import app
from twin.api.security import TWIN_TOKEN

HUGE = 2**62
NOW = 1_800_000_000_000
BUCKET = {"bucket_start_ts": NOW}
STREAK = {"streak_id": "invented", "started_at_ts": NOW, "ended_at_ts": NOW}


@pytest.mark.parametrize(
    "path, body",
    [
        ("/v1/insights/focus-streak", {**STREAK, "duration_minutes": HUGE}),
        ("/v1/insights/activity-bucket", {**BUCKET, "coding_active_seconds": HUGE}),
        ("/v1/insights/activity-bucket", {**BUCKET, "app_switch_count": -1}),
    ],
)
def test_impossible_counters_are_refused(path, body):
    client = TestClient(app, base_url="http://127.0.0.1")
    assert path in app.openapi()["paths"]
    r = client.post(path, json=body, headers={"X-Twin-Token": TWIN_TOKEN})
    assert r.status_code == 422
