from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel


class ConsentScope(StrEnum):
    RECORD = "record"
    PROCESS = "process"
    SHARE_WITH_CLINIC = "share_with_clinic"


class ConsentRecord(BaseModel):
    id: str
    case_id: str
    patient_id: str
    version: int
    scopes: list[ConsentScope]
    granted: bool
    revoked_at: datetime | None = None
    recorded_at: datetime
    utterance_hash: str = ""
