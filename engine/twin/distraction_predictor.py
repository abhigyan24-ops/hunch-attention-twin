"""Distraction Time Predictor & Human Summary Generator.

Operates purely over authentic SQLite telemetry (real_activity_buckets, focus_streaks,
context_snapshots, held_notifications) and produces plain-English human predictions.
Zero synthetic or fabricated data in production paths.
"""

import datetime
import math
import statistics
from typing import Any, Dict, List, Optional

from .ingest.db import Database
from .logical_day import get_logical_day_key, get_logical_day_start_ts


# Focused time an hour of the day needs before it can be called the best one.
MIN_FOCUS_SECONDS = 5 * 60


def _format_hour_12h(hour: int) -> str:
    h = hour % 24
    period = "AM" if h < 12 else "PM"
    h12 = 12 if h in (0, 12) else h % 12
    return f"{h12}:00 {period}"


def _format_hour_window(start_hour: int, end_hour: int) -> str:
    return f"{_format_hour_12h(start_hour)} – {_format_hour_12h(end_hour)}"


class DistractionPredictor:
    def __init__(self, db: Database):
        self.db = db

    def predict_human_summary(
        self,
        current_streak_minutes: int = 0,
        circadian_state: Optional[Any] = None,
        in_call: bool = False,
    ) -> Dict[str, Any]:
        real_minutes = self.db.get_total_real_activity_minutes()
        is_calibrated = real_minutes >= 30

        # 1. Calibration status
        if not is_calibrated:
            status_label = f"Learning your natural focus rhythm ({real_minutes} / 30 mins of real activity recorded)"
        else:
            status_label = "Personalized to your rhythm"

        calibration_status = {
            "isCalibrated": is_calibrated,
            "realMinutesTracked": real_minutes,
            "minMinutesRequired": 30,
            "statusLabel": status_label,
        }

        # 2. Distraction Forecast
        streaks = self.db.get_focus_streaks()
        now_hour = datetime.datetime.now().hour

        if streaks and is_calibrated:
            # Check for hour-specific streaks
            hour_streaks = [s for s in streaks if s.get("hour_of_day") == now_hour]
            if len(hour_streaks) >= 2:
                typical_streak = int(round(statistics.median([s["duration_minutes"] for s in hour_streaks])))
            else:
                typical_streak = int(round(statistics.median([s["duration_minutes"] for s in streaks])))
            typical_streak = max(5, typical_streak)

            # Determine primary trigger
            trigger_counts: Dict[str, int] = {}
            for s in streaks:
                src = s.get("broke_by_source", "app_switch")
                trigger_counts[src] = trigger_counts.get(src, 0) + 1
            most_common = max(trigger_counts.items(), key=lambda x: x[1])[0] if trigger_counts else "phone_pickup"
            trigger_labels = {
                "phone_pickup": "Phone pickups",
                "app_switch": "App switching",
                "notification": "Incoming alerts",
                "natural_break": "Natural break",
            }
            primary_trigger = trigger_labels.get(most_common, "Phone pickups")
        elif is_calibrated:
            # Enough activity, but no finished streak yet: there is nothing to report.
            typical_streak = None
            primary_trigger = None
        else:
            typical_streak = 25
            primary_trigger = "Calibrating"

        minutes_until = None if typical_streak is None else max(0, typical_streak - current_streak_minutes)
        pre_distraction_trigger = bool(
            is_calibrated and minutes_until is not None and minutes_until <= 3
            and current_streak_minutes >= 5 and not in_call
        )

        # High-risk window calculation from real_activity_buckets
        # One hour cannot be both the best and the worst, so at least two are needed to compare.
        hourly_stats = self.db.get_hourly_activity_stats(days=14)
        if len(hourly_stats) < 2:
            hourly_stats = []

        def flow_score(row: Dict[str, Any]) -> float:
            coding = row.get("total_coding_s", 0) or 0
            switches = max(1, (row.get("total_app_switches", 0) or 0) + (row.get("total_phone_unlocks", 0) or 0))
            return float(coding / switches)

        # An hour is only named for something that happened in it. Without this, a tie at zero
        # would pick whichever hour comes first.
        focus_hours = [h for h in hourly_stats if (h.get("total_coding_s") or 0) >= MIN_FOCUS_SECONDS]
        best_hour = max(focus_hours, key=flow_score)["hour_of_day"] if focus_hours else None
        risk_hours = [
            h for h in hourly_stats
            if h["hour_of_day"] != best_hour
            and ((h.get("total_distracted") or 0) > 0 or (h.get("total_phone_unlocks") or 0) > 0)
        ]

        if risk_hours and is_calibrated:
            # Score risk: high app switches, phone unlocks, or was_distracted
            def risk_score(row: Dict[str, Any]) -> float:
                distracted = row.get("total_distracted", 0) or 0
                switches = row.get("total_app_switches", 0) or 0
                unlocks = row.get("total_phone_unlocks", 0) or 0
                coding = max(1, (row.get("total_coding_s", 0) or 0) // 60)
                return float(distracted * 10 + (switches + unlocks * 2) / coding)

            worst_hour = max(risk_hours, key=risk_score)["hour_of_day"]
            next_high_risk = _format_hour_window(worst_hour, (worst_hour + 1) % 24)
        else:
            next_high_risk = "Not enough history yet" if is_calibrated else "Calibrating (30m activity required)"

        if in_call:
            human_headline = "Focus countdown paused during active call or meeting."
        elif is_calibrated and typical_streak is None:
            human_headline = "Finish a focus streak to see how long you usually focus."
        elif is_calibrated and current_streak_minutes <= 0:
            human_headline = f"You usually stay focused for about {typical_streak} minutes."
        elif is_calibrated:
            human_headline = (
                f"You usually get distracted around minute {typical_streak} "
                f"(~{minutes_until} mins from now)."
            )
        else:
            human_headline = "Learning your rhythm. Keep working to personalize your distraction shield."

        distraction_forecast = {
            "typicalStreakMinutes": typical_streak,
            "currentStreakMinutes": current_streak_minutes,
            "minutesUntilLikelyDistraction": minutes_until,
            "preDistractionShieldTrigger": pre_distraction_trigger,
            "nextHighRiskWindow": next_high_risk,
            "primaryTrigger": primary_trigger,
            "humanHeadline": human_headline,
            "humanActionLabel": "Turn on Quiet Shield for 15 mins",
            "isPausedByCall": in_call,
        }

        # 3. Peak Focus Window
        if best_hour is not None and is_calibrated:
            peak_window_label = _format_hour_window(best_hour, (best_hour + 2) % 24)
            peak_headline = f"Your deepest focus usually happens between {peak_window_label}."
        else:
            if is_calibrated:
                peak_window_label = "Not enough history yet"
                peak_headline = "Your peak focus window will appear after a few days of activity."
            else:
                peak_window_label = "Calibrating"
                peak_headline = "Your peak focus window will appear after 30 mins of real activity."

        peak_focus = {
            "windowLabel": peak_window_label,
            "humanHeadline": peak_headline,
        }

        # 4. Today Impact & Circadian Adaptive Session Sizing
        # Compute real deep work today using 4:00 AM logical circadian day boundary
        today_start_ts = get_logical_day_start_ts()
        with self.db.get_connection() as conn:
            cur = conn.cursor()
            cur.execute(
                "SELECT SUM(duration_minutes) AS total_min FROM focus_streaks WHERE started_at_ts >= ?",
                (today_start_ts,),
            )
            r = cur.fetchone()
            today_streak_min = int(r["total_min"]) if r and r["total_min"] else 0

            cur.execute(
                "SELECT SUM(coding_active_seconds) AS total_s FROM real_activity_buckets WHERE bucket_start_ts >= ?",
                (today_start_ts,),
            )
            r = cur.fetchone()
            today_bucket_min = int((r["total_s"] or 0) // 60) if r else 0

            deep_work_minutes = max(today_streak_min, today_bucket_min, current_streak_minutes)

            cur.execute(
                "SELECT COUNT(*) AS held_cnt FROM held_notifications WHERE arrived_at_ts >= ?",
                (today_start_ts,),
            )
            r = cur.fetchone()
            held_cnt = int(r["held_cnt"]) if r else 0

        # Circadian sleep-adjusted session sizing
        recommended_minutes = 50
        session_reason = "A standard focus block"
        if circadian_state is not None:
            sleep_min = getattr(circadian_state, "lastNightSleepMinutes", 420)
            if sleep_min < 360:
                hours = sleep_min // 60
                mins = sleep_min % 60
                recommended_minutes = 25
                session_reason = f"Adjusted for {hours}h {mins}m sleep last night"
            else:
                hours = sleep_min // 60
                mins = sleep_min % 60
                recommended_minutes = 50
                session_reason = f"Matched to your healthy {hours}h {mins}m sleep rhythm"

        today_impact = {
            "deepWorkMinutes": deep_work_minutes,
            "interruptionsBlocked": held_cnt,
            "recommendedSessionMinutes": recommended_minutes,
            "sessionReason": session_reason,
        }

        return {
            "calibrationStatus": calibration_status,
            "distractionForecast": distraction_forecast,
            "peakFocusWindow": peak_focus,
            "todayImpact": today_impact,
        }

    def _longest_streak_insight(self, start_ts: int) -> str:
        streaks = [s for s in self.db.get_focus_streaks() if s["started_at_ts"] >= start_ts]
        if not streaks:
            return "No focus streaks recorded this week."
        best = max(streaks, key=lambda s: s["duration_minutes"])
        return f"Your longest streak was {best['duration_minutes']} minutes, starting around {_format_hour_12h(best['hour_of_day'])}."

    def compute_weekly_wrapped(self, days: int = 7) -> Dict[str, Any]:
        real_minutes = self.db.get_total_real_activity_minutes()
        is_calibrated = real_minutes >= 30

        # Days start at 4 AM, the same as "today" everywhere else, so late nights count towards the evening before.
        today = datetime.date.fromisoformat(get_logical_day_key())
        dates = [today - datetime.timedelta(days=i) for i in range(days - 1, -1, -1)]
        first_day = datetime.datetime.combine(dates[0], datetime.time(hour=4))
        start_ts = int(first_day.timestamp() * 1000)

        total_deep_work_min = 0
        longest_streak_min = 0
        daily_map: Dict[str, Dict[str, int]] = {
            d.isoformat(): {"deepWorkMinutes": 0, "interruptionsHeld": 0} for d in dates
        }

        with self.db.get_connection() as conn:
            cur = conn.cursor()
            cur.execute(
                "SELECT started_at_ts, duration_minutes FROM focus_streaks WHERE started_at_ts >= ?",
                (start_ts,),
            )
            for r in cur.fetchall():
                d_min = int(r["duration_minutes"])
                total_deep_work_min += d_min
                if d_min > longest_streak_min:
                    longest_streak_min = d_min
                key = get_logical_day_key(r["started_at_ts"])
                if key in daily_map:
                    daily_map[key]["deepWorkMinutes"] += d_min

            cur.execute(
                "SELECT bucket_start_ts, coding_active_seconds, notifications_held_count FROM real_activity_buckets WHERE bucket_start_ts >= ?",
                (start_ts,),
            )
            active_seconds = dict.fromkeys(daily_map, 0)
            for r in cur.fetchall():
                held = int(r["notifications_held_count"] or 0)
                key = get_logical_day_key(r["bucket_start_ts"])
                if key in daily_map:
                    daily_map[key]["interruptionsHeld"] += held
                    active_seconds[key] += int(r["coding_active_seconds"] or 0)
            # Alerts the paired phone held.
            cur.execute("SELECT arrived_at_ts, count FROM held_notifications WHERE arrived_at_ts >= ?", (start_ts,))
            for r in cur.fetchall():
                key = get_logical_day_key(r["arrived_at_ts"])
                if key in daily_map:
                    daily_map[key]["interruptionsHeld"] += int(r["count"] or 1)
            # A day with no finished streak still counts its recorded activity, all of it.
            for key, seconds in active_seconds.items():
                if daily_map[key]["deepWorkMinutes"] == 0:
                    daily_map[key]["deepWorkMinutes"] = seconds // 60
                    total_deep_work_min += seconds // 60

            shield_saves = self.db.get_compile_shield_saves_count(since_ts=start_ts)

            cur.execute("SELECT COUNT(*) AS tab_cnt FROM parked_tabs WHERE parked_at_ts >= ?", (start_ts,))
            row = cur.fetchone()
            tabs_parked_count = int(row["tab_cnt"]) if row and row["tab_cnt"] else 0

        ordered_days = [
            {"day": d.strftime("%a"), "date": d.strftime("%b %d"), **daily_map[d.isoformat()]} for d in dates
        ]

        total_hours = round(total_deep_work_min / 60.0, 1)

        if not is_calibrated:
            human_headline = f"Building your weekly rhythm ({real_minutes} / 30 mins recorded)"
            sleep_insight = "Continue recording sessions to unlock your sleep-focus correlation."
        else:
            human_headline = f"Protected {total_hours} hours of deep flow this week."
            sleep_insight = self._longest_streak_insight(start_ts)

        return {
            "isCalibrated": is_calibrated,
            "totalDeepWorkHours": total_hours,
            "totalDeepWorkMinutes": total_deep_work_min,
            "longestStreakMinutes": longest_streak_min,
            "compileShieldSaves": shield_saves,
            "tabsParkedCount": tabs_parked_count,
            "humanSummaryHeadline": human_headline,
            "sleepFocusInsight": sleep_insight,
            "days": ordered_days,
            "interruptionsHeld": sum(day["interruptionsHeld"] for day in ordered_days),
        }
