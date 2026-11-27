from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel, Field


class FacilityType(StrEnum):
    HOSPITAL = "hospital"
    CLINIC = "clinic"


class Facility(BaseModel):
    id: str
    name: str
    facility_type: FacilityType
    town: str


class Patient(BaseModel):
    id: str
    preferred_language: str = "hi"
    shared_phone: bool = False
    phone_hash: str = ""


class CaseStatus(StrEnum):
    OPEN = "open"
    IN_REVIEW = "in_review"
    REFERRED = "referred"
    COMPLETED = "completed"
    CLOSED = "closed"


class Case(BaseModel):
    id: str
    patient_id: str
    origin_hospital_id: str
    assigned_coordinator_id: str
    status: CaseStatus = CaseStatus.OPEN
    care_plan_version: int = 1
    concern_summary: str = ""
    barrier_category: str = ""
    callback_window: str = ""
    created_at: datetime
    updated_at: datetime
    metadata: dict[str, str] = Field(default_factory=dict)
