from datetime import datetime
from typing import Protocol

from pydantic import BaseModel, Field

from carerelay.core.clock import Clock
from carerelay.domain.roles import Role
from carerelay.persistence.crypto import EnvelopeCrypto
from carerelay.persistence.uow import UnitOfWork

ROLE_MATRIX: dict[str, frozenset[Role]] = {
    "record_consent": frozenset({Role.PATIENT_SESSION, Role.COORDINATOR, Role.ADMIN}),
    "revoke_consent": frozenset({Role.PATIENT_SESSION, Role.COORDINATOR, Role.ADMIN}),
    "create_case": frozenset(
        {Role.PATIENT_SESSION, Role.COORDINATOR, Role.HOSPITAL_STAFF, Role.ADMIN}
    ),
    "capture_concern": frozenset({Role.PATIENT_SESSION, Role.COORDINATOR, Role.ADMIN}),
    "confirm_readback": frozenset({Role.PATIENT_SESSION, Role.COORDINATOR, Role.ADMIN}),
    "record_barrier": frozenset({Role.PATIENT_SESSION, Role.COORDINATOR, Role.ADMIN}),
    "set_callback_time": frozenset({Role.PATIENT_SESSION, Role.COORDINATOR, Role.ADMIN}),
    "approve_next_step": frozenset({Role.DOCTOR, Role.ADMIN}),
    "create_referral": frozenset(
        {Role.COORDINATOR, Role.SENIOR_COORDINATOR, Role.HOSPITAL_STAFF, Role.ADMIN}
    ),
    "clinic_accept": frozenset({Role.CLINIC_STAFF, Role.ADMIN}),
    "clinic_decline": frozenset({Role.CLINIC_STAFF, Role.ADMIN}),
    "confirm_slot": frozenset({Role.CLINIC_STAFF, Role.ADMIN}),
    "record_no_show": frozenset({Role.CLINIC_STAFF, Role.COORDINATOR, Role.ADMIN}),
    "reassign_owner": frozenset({Role.COORDINATOR, Role.SENIOR_COORDINATOR, Role.ADMIN}),
    "record_visit_completed": frozenset({Role.CLINIC_STAFF}),
    "human_handoff": frozenset(Role),
}


class ActionRequest(BaseModel):
    action_type: str
    case_id: str
    actor_id: str
    actor_role: Role
    actor_facility_id: str | None = None
    idempotency_key: str
    expected_care_plan_version: int | None = None
    payload: dict[str, str] = Field(default_factory=dict)


class ActionResult(BaseModel):
    ok: bool = True
    action_type: str
    case_id: str
    entity_id: str
    timeline_seq: int
    care_plan_version: int
    details: dict[str, str] = Field(default_factory=dict)


class ActionContext:
    def __init__(
        self,
        uow: UnitOfWork,
        crypto: EnvelopeCrypto,
        clock: Clock,
        now: datetime,
    ) -> None:
        self.uow = uow
        self.crypto = crypto
        self.clock = clock
        self.now = now


class ActionHandler(Protocol):
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult: ...


class EventPublisher(Protocol):
    async def publish(
        self,
        seq: int,
        event_id: str,
        case_id: str,
        event_type: str,
        payload_json: str,
    ) -> None: ...


def make_result(
    req: ActionRequest, entity_id: str, ver: int, **details: str
) -> ActionResult:
    return ActionResult(
        action_type=req.action_type,
        case_id=req.case_id,
        entity_id=entity_id,
        timeline_seq=0,
        care_plan_version=ver,
        details=details,
    )
