"""The numbers shown in the panel must agree with each other and with the recorded data."""

import datetime
import time

import pytest

from engine.twin.distraction_predictor import DistractionPredictor
from engine.twin.ingest.db import Database
from engine.twin.logical_day import get_logical_day_start_ts
from engine.twin.simulator.simulate import SimulationResult, _lost_minutes
from engine.twin.simulator.stages import SemiMarkovState

DAY = 86_400_000


@pytest.fixture
def db(tmp_path):
    return Database(tmp_path / "numbers.db")


def bucket(db, ts, seconds, **extra):
    when = datetime.datetime.fromtimestamp(ts / 1000)
    db.record_activity_bucket({
        "bucket_start_ts": ts, "hour_of_day": when.hour, "day_of_week": when.weekday(),
        "coding_active_seconds": seconds, "app_switch_count": 0, "phone_unlock_count": 0,
        "notifications_held_count": 0, "was_distracted": 0, **extra,
    })


def test_every_bucket_of_a_day_counts(db):
    start = get_logical_day_start_ts() - 2 * DAY + 6 * 3_600_000
    for i in range(6):
        bucket(db, start + i * 300_000, 300)
    week = DistractionPredictor(db).compute_weekly_wrapped()
    assert week["totalDeepWorkMinutes"] == 30
    assert week["days"][4]["deepWorkMinutes"] == 30


def test_today_is_the_same_on_every_screen(db):
    bucket(db, get_logical_day_start_ts(), 300)
    predictor = DistractionPredictor(db)
    today = predictor.predict_human_summary()["todayImpact"]["deepWorkMinutes"]
    assert today == predictor.compute_weekly_wrapped()["days"][-1]["deepWorkMinutes"] == 5


def test_best_and_riskiest_hour_are_never_the_same(db):
    start = get_logical_day_start_ts() - DAY + 5 * 3_600_000
    for i in range(8):
        bucket(db, start + i * 300_000, 300, was_distracted=1)
    one_hour = DistractionPredictor(db).predict_human_summary()
    assert one_hour["peakFocusWindow"]["windowLabel"] == "Not enough history yet"
    assert one_hour["distractionForecast"]["nextHighRiskWindow"] == "Not enough history yet"

    bucket(db, start + 5 * 3_600_000, 60, app_switch_count=9)
    two_hours = DistractionPredictor(db).predict_human_summary()
    assert two_hours["peakFocusWindow"]["windowLabel"].split(" –")[0] != two_hours["distractionForecast"]["nextHighRiskWindow"].split(" –")[0]


def test_staying_focused_through_a_held_notification_costs_nothing():
    assert _lost_minutes("HOLD", SemiMarkovState.FOCUSED, 30.0) == 0
    assert _lost_minutes("HOLD", SemiMarkovState.IDLE_BREAK, 5.0) == 5.0
    assert _lost_minutes("ALLOW", SemiMarkovState.FOCUSED, 0.4) == 0.4
