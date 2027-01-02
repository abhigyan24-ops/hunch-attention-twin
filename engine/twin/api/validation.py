"""Limits for values that would otherwise crash a route or damage the saved model.

The item models only check. Routes keep working with the dictionaries the client sent.
"""

from typing import Annotated, Any, Dict, List, Optional, Type

from pydantic import BaseModel, Field

# Milliseconds since 1970, up to the year 2100.
TimestampMs = Annotated[int, Field(ge=0, le=4_102_444_800_000)]
Millis = Annotated[float, Field(ge=0, le=4_102_444_800_000, allow_inf_nan=False)]
# What SQLite can store in an INTEGER column.
SqlInt = Annotated[int, Field(ge=-(2**63), le=2**63 - 1)]
# Counters and durations get added up, so a single huge one would overflow every later total.
Counter = Annotated[int, Field(ge=0, le=1_000_000_000)]
Number = Annotated[float, Field(ge=-1e15, le=1e15, allow_inf_nan=False)]
# One huge or non-finite value here would stay in the saved model for good.
Weight = Annotated[float, Field(ge=-1e12, le=1e12, allow_inf_nan=False)]
Weights = Annotated[List[Weight], Field(max_length=64)]
WeightMatrix = Annotated[List[Weights], Field(max_length=16)]
Features = Weights
SampleCount = Annotated[int, Field(ge=0, le=1_000_000_000)]


class EventItem(BaseModel):
    device_id: str = "unknown"
    ts: Millis = 0
    event_type: str = "generic"


class InputSummaryItem(BaseModel):
    device_id: str = "laptop"
    window_start: Millis = 0
    window_end: Millis = 0
    keystrokes: Number = 0
    mouse_px: Number = 0
    idle_s: Number = 0
    active_app: Optional[str] = ""
    category: str = "unknown"


class NotificationValues(BaseModel):
    urgency_score: Number = 0
    category: Optional[str] = None
    sender_hash: Optional[str] = None


class NotificationItem(NotificationValues):
    notif_id: str
    device_id: str = "phone"
    post_time: Millis
    app_pkg: Optional[str] = ""
    action_taken: Optional[str] = "ALLOW"
    hold_until: Optional[Millis] = None


class ContextValues(BaseModel):
    focus_depth: Number = 0.5
    fatigue: Number = 0.3


def checked(model: Type[BaseModel], items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Validates every item and returns the originals. Raises pydantic's ValidationError."""
    for item in items:
        model.model_validate(item)
    return items
