from datetime import datetime

from pydantic import BaseModel, Field


class CarePlan(BaseModel):
    id: str
    case_id: str
    version: int = Field(ge=1)
    next_step: str
    approved_by_doctor_id: str | None = None
    approved_at: datetime | None = None
    facility_options: list[str] = Field(default_factory=list)
    updated_at: datetime
