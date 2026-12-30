import pytest

from twin.ml_model import MLManager, extract_features
from twin.nudges import GAP_SECONDS, NudgeBook
from twin.sessionize.activity import phone_activity_before


@pytest.fixture()
def ml(tmp_path):
    return MLManager(db_path=tmp_path / "ml.db")


def test_answers_teach_the_bandit_which_suggestion_to_make(ml):
    now = [0.0]
    book = NudgeBook(clock=lambda: now[0])
    features = extract_features({"hour_of_day": 15, "session_elapsed_mins": 40})
    shown = []
    for _ in range(80):
        now[0] += GAP_SECONDS
        nudge = book.offer(ml, features, 40)
        if nudge:
            shown.append(nudge["arm"])
            response = "accepted" if nudge["arm"] == "micro_break_prompt" else "dismissed"
            assert book.answer(ml, nudge["id"], response)
    assert shown[-10:] == ["micro_break_prompt"] * 10


def test_one_suggestion_at_a_time_and_none_early_in_a_session(ml):
    now = [GAP_SECONDS]
    book = NudgeBook(clock=lambda: now[0])
    features = extract_features({})
    assert book.offer(ml, features, 5) is None
    assert not book.answer(ml, "nope", "accepted")


def test_phone_pickups_and_alerts_are_counted_once():
    events = [{"ts": 1000, "event_type": kind} for kind in ("unlock", "pickup", "notif_posted", "notif_posted")]
    events.append({"ts": -10**7, "event_type": "unlock"})
    assert phone_activity_before(events, 2000) == {"unlocks_last_15m": 1, "notifications_last_15m": 2}


def test_week_counts_the_alerts_the_phone_held(tmp_path):
    import time

    from twin.distraction_predictor import DistractionPredictor
    from twin.ingest.db import Database

    database = Database(str(tmp_path / "week.db"))
    database.record_held_notification({"id": "a", "app_label": "social", "count": 3, "arrived_at_ts": int(time.time() * 1000)})
    assert DistractionPredictor(database).compute_weekly_wrapped()["interruptionsHeld"] == 3
