"""Turns raw laptop events into focus streaks, activity buckets and training rows.

Laptop events say when something changed (a window switch, going idle), so the state
between two events is the state set by the first one. Everything here is a pure function
of the event list, which keeps it easy to test.
"""

from __future__ import annotations

import datetime
import math
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Sequence, Tuple

from .timeline import parse_payload_safe

FOCUS_CATEGORIES = {"coding", "docs", "learning"}
DISTRACTING_CATEGORIES = {"social", "video", "short_video", "games", "shopping"}
BROWSER_PROCESSES = {"chrome", "msedge", "firefox", "brave"}

MINUTE_MS = 60_000
STEP_MINUTES = 5
STEP_MS = STEP_MINUTES * MINUTE_MS
# With no event for this long the laptop was probably asleep, so the state is unknown.
MAX_SILENCE_MS = 30 * MINUTE_MS
# A glance shorter than this does not end a streak.
DISTRACTION_MS = 1 * MINUTE_MS
# Idle or unclassified time longer than this ends a streak as a break.
BREAK_MS = 5 * MINUTE_MS
MIN_STREAK_MS = 2 * MINUTE_MS


@dataclass(frozen=True)
class Segment:
    start_ts: int
    end_ts: int
    state: str  # "focus", "distracted", "neutral", "idle" or "unknown"


@dataclass(frozen=True)
class Streak:
    start_ts: int
    end_ts: int
    ended_by_distraction: bool

    @property
    def streak_id(self) -> str:
        return f"laptop_{self.start_ts}"

    @property
    def minutes(self) -> float:
        return (self.end_ts - self.start_ts) / MINUTE_MS


def _state(category: str, idle: bool) -> str:
    if idle:
        return "idle"
    if category in FOCUS_CATEGORIES:
        return "focus"
    if category in DISTRACTING_CATEGORIES:
        return "distracted"
    return "neutral"


def build_segments(events: Sequence[Dict[str, Any]], now_ms: int) -> List[Segment]:
    """Splits time into stretches with one state, from the first event up to now."""
    segments: List[Segment] = []
    category, idle, in_browser = "unknown", False, False
    ordered = sorted((e for e in events if int(e["ts"]) <= now_ms), key=lambda e: int(e["ts"]))

    for i, event in enumerate(ordered):
        kind = event.get("event_type")
        payload = parse_payload_safe(event.get("payload"))
        if kind == "window_change":
            category = str(payload.get("appCat", "unknown"))
            process = str(payload.get("app", "")).lower().removesuffix(".exe")
            in_browser, idle = process in BROWSER_PROCESSES, False
        elif kind == "tab_category" and in_browser:
            category = str(payload.get("domainCat", "unknown"))
        elif kind == "idle_start":
            idle = True
        elif kind in ("idle_end", "edit_burst"):
            idle = False

        start = int(event["ts"])
        end = int(ordered[i + 1]["ts"]) if i + 1 < len(ordered) else now_ms
        known_until = min(end, start + MAX_SILENCE_MS)
        for seg_start, seg_end, state in (
            (start, known_until, _state(category, idle)),
            (known_until, end, "unknown"),
        ):
            if seg_end <= seg_start:
                continue
            if segments and segments[-1].state == state and segments[-1].end_ts == seg_start:
                segments[-1] = Segment(segments[-1].start_ts, seg_end, state)
            else:
                segments.append(Segment(seg_start, seg_end, state))
    return segments


def find_streaks(segments: Sequence[Segment]) -> Tuple[List[Streak], Optional[Streak]]:
    """Returns the finished streaks, and the one still running if there is one."""
    finished: List[Streak] = []
    start: Optional[int] = None
    focus_end = 0

    def close(distracted: bool) -> None:
        nonlocal start
        if start is not None and focus_end - start >= MIN_STREAK_MS:
            finished.append(Streak(start, focus_end, distracted))
        start = None

    for seg in segments:
        if seg.state == "focus":
            if start is None:
                start = seg.start_ts
            focus_end = seg.end_ts
        elif start is not None:
            if seg.state == "distracted" and seg.end_ts - seg.start_ts >= DISTRACTION_MS:
                close(distracted=True)
            elif seg.end_ts - focus_end > BREAK_MS:
                close(distracted=False)

    running = Streak(start, focus_end, False) if start is not None else None
    return finished, running


def switches_before(events: Sequence[Dict[str, Any]], ts: int, minutes: int = 15) -> int:
    return sum(
        1
        for e in events
        if e.get("event_type") == "window_change" and ts - minutes * MINUTE_MS < int(e["ts"]) <= ts
    )


def phone_activity_before(phone_events: Sequence[Dict[str, Any]], ts: int, minutes: int = 15) -> Dict[str, int]:
    """Phone pickups and alerts in the window, from events the paired phone sent."""
    counts = {"unlock": 0, "pickup": 0, "notif_posted": 0}
    for e in phone_events:
        kind = e.get("event_type")
        if kind in counts and ts - minutes * MINUTE_MS < int(e["ts"]) <= ts:
            counts[kind] += 1
    # One unlock can be reported as both a pickup and an unlock.
    return {
        "unlocks_last_15m": max(counts["unlock"], counts["pickup"]),
        "notifications_last_15m": counts["notif_posted"],
    }


def training_rows(
    streak: Streak,
    events: Sequence[Dict[str, Any]],
    sleep_minutes: float = 480.0,
    phone_events: Sequence[Dict[str, Any]] = (),
) -> List[Tuple[Dict[str, Any], bool]]:
    """One row per five-minute step of a streak: did focus end in this step?

    A streak that ended in a break is censored. We know focus lasted at least that long but
    not when a distraction would have come, so its unfinished last step teaches nothing.
    """
    length = streak.end_ts - streak.start_ts
    full_steps = length // STEP_MS
    outcomes = [False] * full_steps
    if streak.ended_by_distraction:
        if length % STEP_MS == 0 and outcomes:
            outcomes[-1] = True
        else:
            outcomes.append(True)

    rows = []
    for k, distracted in enumerate(outcomes, start=1):
        at = min(streak.start_ts + k * STEP_MS, streak.end_ts)
        clock = datetime.datetime.fromtimestamp(at / 1000)
        rows.append((
            {
                "hour_of_day": clock.hour,
                "minute_of_hour": clock.minute,
                "session_elapsed_mins": k * STEP_MINUTES,
                "mins_since_last_break": k * STEP_MINUTES,
                "switches_last_15m": switches_before(events, at),
                "last_night_sleep_mins": sleep_minutes,
                **phone_activity_before(phone_events, at),
            },
            distracted,
        ))
    return rows


def build_buckets(
    segments: Sequence[Segment], events: Sequence[Dict[str, Any]], from_ts: int
) -> List[Dict[str, Any]]:
    """Five-minute activity totals. Buckets with no activity are left out."""
    totals: Dict[int, Dict[str, float]] = {}
    for seg in segments:
        if seg.state in ("idle", "unknown"):
            continue
        bucket = max(seg.start_ts, from_ts) // STEP_MS * STEP_MS
        while bucket < seg.end_ts:
            overlap = min(seg.end_ts, bucket + STEP_MS) - max(seg.start_ts, bucket)
            if overlap > 0 and bucket >= from_ts:
                row = totals.setdefault(bucket, {"focus": 0, "distracted": 0})
                if seg.state in row:
                    row[seg.state] += overlap
            bucket += STEP_MS

    buckets = []
    for start, row in sorted(totals.items()):
        clock = datetime.datetime.fromtimestamp(start / 1000)
        buckets.append({
            "bucket_start_ts": start,
            "hour_of_day": clock.hour,
            "day_of_week": clock.weekday(),
            "coding_active_seconds": math.floor(row["focus"] / 1000),
            "app_switch_count": sum(
                1 for e in events
                if e.get("event_type") == "window_change" and start <= int(e["ts"]) < start + STEP_MS
            ),
            "was_distracted": row["distracted"] >= DISTRACTION_MS,
        })
    return buckets
