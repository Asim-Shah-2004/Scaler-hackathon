from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel


class AppointmentStatus(StrEnum):
    PROPOSED = "proposed"
    HELD = "held"
    CONFIRMED = "confirmed"
    ATTENDED = "attended"
    NO_SHOW = "no_show"
    CANCELLED = "cancelled"


class SlotHold(BaseModel):
    id: str
    clinic_id: str
    slot_iso: str
    held_until: datetime
    case_id: str


class Appointment(BaseModel):
    id: str
    case_id: str
    referral_id: str
    clinic_id: str
    slot_iso: str
    status: AppointmentStatus = AppointmentStatus.PROPOSED
    confirmed_by_clinic_staff_id: str | None = None
    created_at: datetime
    updated_at: datetime
