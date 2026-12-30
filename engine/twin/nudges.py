"""Turns the contextual bandit into suggestions that learn from the answers."""

from __future__ import annotations

import secrets
import threading
import time
from typing import Any, Dict, List, Optional, Tuple

from .ml_model import ARM_LABELS, MLManager

MIN_SESSION_MINUTES = 15
GAP_SECONDS = 20 * 60
REWARDS = {"accepted": 1.0, "dismissed": -0.5, "ignored": -0.1}


class NudgeBook:
    """Holds the one open suggestion until it is answered."""

    def __init__(self, clock=time.monotonic) -> None:
        self._clock = clock
        self._lock = threading.Lock()
        self._open: Optional[Tuple[Dict[str, Any], List[float]]] = None
        self._next_at = 0.0

    def offer(self, ml: MLManager, features: List[float], session_minutes: int) -> Optional[Dict[str, Any]]:
        with self._lock:
            if session_minutes < MIN_SESSION_MINUTES:
                return None
            if self._open:
                return self._open[0]
            if self._clock() < self._next_at:
                return None
            self._next_at = self._clock() + GAP_SECONDS
            arm = ml.bandit.select_best_arm(features)
            if arm == "stay_silent":
                # Silence earns nothing, so the other suggestions get their turn over time.
                ml.bandit.record_reward(arm, features, 0.0)
                ml.save()
                return None
            nudge = {"id": secrets.token_hex(8), "arm": arm, "label": ARM_LABELS[arm]}
            self._open = (nudge, features)
            return nudge

    def answer(self, ml: MLManager, nudge_id: str, response: str) -> bool:
        with self._lock:
            if not self._open or self._open[0]["id"] != nudge_id:
                return False
            nudge, features = self._open
            self._open = None
            ml.bandit.record_reward(nudge["arm"], features, REWARDS[response])
            ml.save()
            return True
