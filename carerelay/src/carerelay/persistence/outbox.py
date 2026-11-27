import random
from datetime import datetime, timedelta

from pydantic import BaseModel


class OutboxJob(BaseModel):
    id: str
    job_type: str
    idempotency_key: str
    payload_json: str
    status: str = "pending"
    attempts: int = 0
    next_attempt_at: datetime
    lease_until: datetime | None = None
    dead_letter_owner_id: str | None = None
    created_at: datetime


def compute_backoff_with_jitter(attempts: int, base_seconds: float = 1.0) -> timedelta:
    cap = min(60.0, base_seconds * (2**attempts))
    delay = random.uniform(0.0, cap)
    return timedelta(seconds=delay)
