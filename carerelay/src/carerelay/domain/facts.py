from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel


class FactStatus(StrEnum):
    PROPOSED = "proposed"
    COMMITTED = "committed"
    VOIDED = "voided"


class FactType(StrEnum):
    CONSENT_GRANTED = "consent.granted"
    CONCERN_CONFIRMED = "concern.confirmed"
    BARRIER_CONFIRMED = "barrier.confirmed"
    CALLBACK_TIME_CONFIRMED = "callback.time_confirmed"
    REFERRAL_ACCEPTED = "referral.accepted"
    APPOINTMENT_CONFIRMED = "appointment.confirmed"
    APPOINTMENT_PENDING = "appointment.pending"
    VISIT_COMPLETED = "visit.completed"


class CaseFact(BaseModel):
    id: str
    case_id: str
    fact_type: FactType
    status: FactStatus = FactStatus.PROPOSED
    value: str
    owner_id: str = ""
    next_update_window: str = ""
    epoch: int = 0
    created_at: datetime
