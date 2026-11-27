from enum import StrEnum

from pydantic import BaseModel


class Role(StrEnum):
    PATIENT_SESSION = "patient_session"
    COORDINATOR = "coordinator"
    SENIOR_COORDINATOR = "senior_coordinator"
    DOCTOR = "doctor"
    HOSPITAL_STAFF = "hospital_staff"
    CLINIC_STAFF = "clinic_staff"
    ADMIN = "admin"


class User(BaseModel):
    id: str
    role: Role
    facility_id: str | None = None
    display_label: str = ""
