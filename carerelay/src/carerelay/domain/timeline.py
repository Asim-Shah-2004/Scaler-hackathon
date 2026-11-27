from datetime import datetime

from pydantic import BaseModel

from carerelay.core.ids import sha256_hex


def compute_event_hash(
    seq: int,
    case_id: str,
    event_type: str,
    actor_id: str,
    payload_json: str,
    prev_hash: str,
) -> str:
    raw = f"{seq}|{case_id}|{event_type}|{actor_id}|{payload_json}|{prev_hash}"
    return sha256_hex(raw)


class TimelineEvent(BaseModel):
    id: str
    seq: int
    case_id: str
    event_type: str
    actor_id: str
    actor_role: str
    payload_json: str
    prev_hash: str
    event_hash: str
    created_at: datetime


HashChainedEvent = TimelineEvent
