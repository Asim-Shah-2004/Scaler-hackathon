from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel, Field

from carerelay.domain.roles import Role


class CardStatus(StrEnum):
    TENTATIVE = "tentative"
    CONFIRMABLE = "confirmable"
    CONFIRMED = "confirmed"
    SUPERSEDED = "superseded"
    VOIDED = "voided"
    EXPIRED = "expired"


class CardProvenance(StrEnum):
    TENTATIVE = "tentative"
    FINAL = "final"


class CardEvidence(BaseModel):
    transcript_span_ids: list[str] = Field(default_factory=list)
    source_event_ids: list[str] = Field(default_factory=list)
    committed_fact_ids: list[str] = Field(default_factory=list)


class ActionCard(BaseModel):
    id: str
    case_id: str
    card_type: str
    status: CardStatus = CardStatus.TENTATIVE
    tentative: bool = True
    provenance: CardProvenance = CardProvenance.TENTATIVE
    owner_id: str
    owner_role: Role
    deadline_at: datetime
    evidence: CardEvidence = Field(default_factory=CardEvidence)
    allowed_actions: dict[str, list[str]] = Field(default_factory=dict)
    care_plan_version: int = 1
    epoch: int = 0
    payload: dict[str, str] = Field(default_factory=dict)
    created_at: datetime
