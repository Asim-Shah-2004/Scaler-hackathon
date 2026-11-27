from enum import StrEnum

from pydantic import BaseModel, Field


class ConversationState(StrEnum):
    GREETING = "greeting"
    IDENTITY_CHECK = "identity_check"
    CONSENT = "consent"
    CONCERN_CAPTURE = "concern_capture"
    CONCERN_READBACK = "concern_readback"
    BARRIER_CAPTURE = "barrier_capture"
    CALLBACK_CAPTURE = "callback_capture"
    CASE_CREATED = "case_created"
    CLOSING = "closing"
    HUMAN_HANDOFF = "human_handoff"
    OPT_OUT = "opt_out"
    EMERGENCY = "emergency"
    NEUTRAL_CALLBACK = "neutral_callback"


class CallSessionState(BaseModel):
    call_id: str
    case_id: str
    language: str = "hi"
    shared_phone: bool = False
    state: ConversationState = ConversationState.GREETING
    identity_verified: bool = False
    consent_granted: bool = False
    concern_text: str = ""
    concern_confirmed: bool = False
    barrier_category: str = ""
    callback_window: str = ""
    epoch: int = 0
    confirmed_slots: list[str] = Field(default_factory=list)
    correction_diffs: list[dict[str, str]] = Field(default_factory=list)
