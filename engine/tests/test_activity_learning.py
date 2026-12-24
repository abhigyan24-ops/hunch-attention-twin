"""Laptop events must reach the model: streaks are found, stored once and trained on."""

import json
import random
import sys
import time

import pytest
from fastapi.testclient import TestClient

import engine.twin.api.app  # noqa: F401  (the package exports "app", which hides the module)
from engine.twin.activity_learner import current_activity, learn_from_activity
from engine.twin.ingest.db import Database
from engine.twin.ml_model import DEFAULT_PRIOR_WEIGHTS, MLManager, OnlineHazardModel, extract_features
from engine.twin.sessionize.activity import (
    Streak,
    build_buckets,
    build_segments,
    find_streaks,
    training_rows,
)

app_module = sys.modules["engine.twin.api.app"]

MINUTE = 60_000
T0 = 1_760_000_100_000  # a five-minute boundary


def window(minute, category, app="Code.exe"):
    return {
        "device_id": "laptop",
        "ts": T0 + int(minute * MINUTE),
        "event_type": "window_change",
        "payload": json.dumps({"app": app, "appCat": category}),
    }


def event(minute, kind, **payload):
    return {
        "device_id": "laptop",
        "ts": T0 + int(minute * MINUTE),
        "event_type": kind,
        "payload": json.dumps(payload),
    }


def streaks(events, now):
    return find_streaks(build_segments(events, T0 + now * MINUTE))


def test_distraction_ends_a_streak():
    finished, running = streaks([window(0, "coding"), window(22, "social", "app.exe")], now=30)
    assert [(s.minutes, s.ended_by_distraction) for s in finished] == [(22, True)]
    assert running is None


def test_short_glance_does_not_end_a_streak():
    events = [window(0, "coding"), window(10, "social", "app.exe"), window(10.5, "coding")]
    finished, running = streaks(events, now=20)
    assert finished == []
    assert running.minutes == 20


def test_long_idle_is_a_break_and_not_a_distraction():
    finished, _ = streaks([window(0, "coding"), event(12, "idle_start", idleSec=60)], now=20)
    assert [(s.minutes, s.ended_by_distraction) for s in finished] == [(12, False)]


def test_silence_is_not_counted_as_focus():
    finished, _ = streaks([window(0, "coding")], now=600)
    assert [(s.minutes, s.ended_by_distraction) for s in finished] == [(30, False)]


def test_browser_tab_sets_the_category():
    events = [window(0, "unknown", "chrome.exe"), event(1, "tab_category", domainCat="learning")]
    _, running = streaks(events, now=9)
    assert running.minutes == 8


def test_training_rows_mark_only_the_last_step_of_a_distracted_streak():
    distracted = training_rows(Streak(T0, T0 + 17 * MINUTE, True), [])
    assert [label for _, label in distracted] == [False, False, False, True]
    taken_as_break = training_rows(Streak(T0, T0 + 17 * MINUTE, False), [])
    assert [label for _, label in taken_as_break] == [False, False, False]


def test_buckets_split_time_on_five_minute_boundaries():
    events = [window(0, "coding"), window(7, "social", "app.exe")]
    buckets = build_buckets(build_segments(events, T0 + 10 * MINUTE), events, T0)
    assert [(b["coding_active_seconds"], b["was_distracted"]) for b in buckets] == [(300, False), (120, True)]


def test_each_streak_trains_the_model_once(tmp_path):
    db = Database(tmp_path / "t.db")
    ml = MLManager(tmp_path / "t.db")
    db.insert_events([window(0, "coding"), window(22, "social", "app.exe")])
    now = T0 + 30 * MINUTE

    assert learn_from_activity(db, ml, T0, now) == {"new_streaks": 1, "training_steps": 5}
    assert learn_from_activity(db, ml, T0, now) == {"new_streaks": 0, "training_steps": 0}
    assert MLManager(tmp_path / "t.db").hazard_model.trained_samples_count == 5

    db.insert_events([window(31, "coding")])
    assert current_activity(db, T0 + 40 * MINUTE)["streak_minutes"] == 9


def test_model_learns_a_person_who_lasts_about_an_hour():
    """The default forecast is far too short for this person. Training must move it closer."""
    rng = random.Random(7)
    model = OnlineHazardModel()
    before = model.predict_minutes_until_distraction({"hour_of_day": 10})["predicted_minutes"]
    for day in range(60):
        length = max(10, rng.gauss(60, 8))
        start = T0 + day * 24 * 60 * MINUTE
        streak = Streak(start, start + int(length * MINUTE), True)
        for context, label in training_rows(streak, []):
            model.train_online_step(extract_features(context), label)
    after = model.predict_minutes_until_distraction({"hour_of_day": 10})["predicted_minutes"]
    assert abs(after - 60) < abs(before - 60)


@pytest.fixture
def client(tmp_path, monkeypatch):
    db = Database(tmp_path / "api.db")
    monkeypatch.setattr(app_module, "db", db)
    monkeypatch.setattr(app_module.distraction_predictor, "db", db)
    monkeypatch.setattr(app_module, "ml_manager", None)
    return TestClient(app_module.app)


def test_ingest_trains_and_reset_forgets(client):
    now = 1_000 * (T0 // 1_000)
    events = [window(0, "coding"), window(22, "social", "app.exe"), window(24, "coding")]
    shift = int(time.time() * 1000) - now - 60 * MINUTE
    for e in events:
        e["ts"] += shift
    batch = {"device_id": "laptop", "client_send_ts": 1, "events": events}
    assert client.post("/ingest/batch", json=batch).status_code == 200
    assert client.get("/v1/ml/status").json()["trained_samples_count"] >= 5
    assert app_module.db.get_focus_streaks()

    assert client.post("/reset").status_code == 200
    assert client.get("/v1/ml/status").json()["trained_samples_count"] == 0
    assert app_module.get_ml_manager().hazard_model.weights == DEFAULT_PRIOR_WEIGHTS
    assert app_module.db.get_focus_streaks() == []
    assert app_module.db.get_total_real_activity_minutes() == 0


def test_events_with_object_payloads_are_stored(client):
    batch = {
        "device_id": "phone",
        "client_send_ts": 1,
        "events": [{"device_id": "phone", "ts": 1, "event_type": "unlock", "payload": {"a": 1}}],
    }
    assert client.post("/ingest/batch", json=batch).status_code == 200


def test_forget_today_deletes_only_today(client):
    now = int(time.time() * 1000)
    old = now - 3 * 24 * 60 * MINUTE
    app_module.db.insert_events([
        {"device_id": "laptop", "ts": ts, "event_type": "idle_start", "payload": "{}"} for ts in (old, now)
    ])
    assert client.post("/v1/privacy/forget-today").json()["deletedRows"] == 1
    assert app_module.db.get_event_count() == 1
