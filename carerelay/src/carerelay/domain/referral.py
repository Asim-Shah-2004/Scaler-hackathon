from datetime import datetime, timedelta
from enum import StrEnum

from pydantic import BaseModel, model_validator

from carerelay.domain.roles import Role


class ReferralStatus(StrEnum):
    QUEUED = "queued"
    DELIVERED = "delivered"
    ACCEPTED = "accepted"
    BOOKED = "booked"
    MISSED = "missed"
    FAILED = "failed"
    COMPLETED = "completed"


TERMINAL_REFERRAL_STATES = frozenset({ReferralStatus.COMPLETED})


class Referral(BaseModel):
    id: str
    case_id: str
    origin_hospital_id: str
    receiving_clinic_id: str
    status: ReferralStatus = ReferralStatus.QUEUED
    owner_id: str
    owner_role: Role
    deadline_at: datetime
    escalation_level: int = 0
    visit_date: str | None = None
    created_at: datetime
    updated_at: datetime

    @model_validator(mode="after")
    def _enforce_accountability_invariant(self) -> "Referral":
        if self.status not in TERMINAL_REFERRAL_STATES and (
            not self.owner_id or not self.owner_role or self.deadline_at is None
        ):
            raise ValueError("Non-terminal referral requires owner_id, owner_role, deadline_at")
        return self


def next_escalation_role(current: Role, level: int) -> tuple[Role, int, timedelta]:
    if level <= 0 and current == Role.COORDINATOR:
        return Role.SENIOR_COORDINATOR, 1, timedelta(hours=4)
    return Role.ADMIN, 2, timedelta(hours=2)


ReferralState = ReferralStatus
