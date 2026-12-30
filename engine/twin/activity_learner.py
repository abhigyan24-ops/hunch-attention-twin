"""Learns from laptop activity: records focus streaks and trains the hazard model."""

from __future__ import annotations

import datetime
import threading
import time
from typing import Any, Dict, Optional

from .ingest.db import Database
from .ml_model import MLManager, extract_features
from .sessionize.activity import (
    MAX_SILENCE_MS,
    MINUTE_MS,
    STEP_MS,
    build_buckets,
    build_segments,
    find_streaks,
    phone_activity_before,
    switches_before,
    training_rows,
)

LOOKBACK_MS = 48 * 60 * MINUTE_MS

_lock = threading.Lock()


def learn_from_activity(
    db: Database,
    ml: MLManager,
    batch_start_ts: int,
    now_ms: Optional[int] = None,
    sleep_minutes: float = 480.0,
) -> Dict[str, int]:
    """Processes everything since the last finished streak. Each streak trains the model once."""
    now_ms = now_ms or int(time.time() * 1000)
    with _lock:
        since = max(db.last_streak_end_ts(), now_ms - LOOKBACK_MS)
        events = db.get_laptop_events(since)
        finished, _ = find_streaks(build_segments(events, now_ms))
        phone = db.get_phone_events(since)
        new_streaks = steps = 0
        for streak in finished:
            started = datetime.datetime.fromtimestamp(streak.start_ts / 1000)
            is_new = db.record_focus_streak({
                "streak_id": streak.streak_id,
                "started_at_ts": streak.start_ts,
                "ended_at_ts": streak.end_ts,
                "duration_minutes": int(streak.minutes),
                "hour_of_day": started.hour,
                "broke_by_source": "app_switch" if streak.ended_by_distraction else "natural_break",
            }, only_if_new=True)
            if not is_new:
                continue
            new_streaks += 1
            for context, distracted in training_rows(streak, events, sleep_minutes, phone):
                ml.hazard_model.train_online_step(extract_features(context), distracted)
                steps += 1
        if steps:
            ml.save()

        # Rebuild the buckets this batch touched, reading back far enough to know the starting state.
        first_bucket = max(batch_start_ts, now_ms - LOOKBACK_MS) // STEP_MS * STEP_MS
        recent = db.get_laptop_events(first_bucket - MAX_SILENCE_MS)
        for bucket in build_buckets(build_segments(recent, now_ms), recent, first_bucket):
            db.record_activity_bucket(bucket)
    return {"new_streaks": new_streaks, "training_steps": steps}


def current_activity(db: Database, now_ms: Optional[int] = None) -> Dict[str, Any]:
    """The running streak and recent switching, in the same terms the model is trained on."""
    now_ms = now_ms or int(time.time() * 1000)
    events = db.get_laptop_events(max(db.last_streak_end_ts(), now_ms - LOOKBACK_MS))
    _, running = find_streaks(build_segments(events, now_ms))
    return {
        "streak_minutes": int(running.minutes) if running else 0,
        "switches_last_15m": switches_before(events, now_ms),
        **phone_activity_before(db.get_phone_events(now_ms - 15 * MINUTE_MS), now_ms),
    }
