from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel


class IdentityStatus(StrEnum):
    UNVERIFIED = "unverified"
    VERIFIED = "verified"
    WRONG_RECIPIENT = "wrong_recipient"


class IdentityCheck(BaseModel):
    id: str
    case_id: str
    call_id: str
    status: IdentityStatus = IdentityStatus.UNVERIFIED
    method: str = "voice_pin_or_dob"
    checked_at: datetime
