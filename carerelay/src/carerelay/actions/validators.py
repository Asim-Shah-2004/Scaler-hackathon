import json

from carerelay.actions.registry import ROLE_MATRIX, ActionRequest
from carerelay.core.errors import ConflictError, ConsentRequiredError, ForbiddenError, NotFoundError
from carerelay.domain.consent import ConsentScope
from carerelay.domain.roles import Role
from carerelay.persistence.uow import UnitOfWork

CONSENT_REQUIRED_ACTIONS: dict[str, ConsentScope] = {
    "capture_concern": ConsentScope.PROCESS,
    "confirm_readback": ConsentScope.PROCESS,
    "record_barrier": ConsentScope.PROCESS,
    "set_callback_time": ConsentScope.PROCESS,
    "create_referral": ConsentScope.SHARE_WITH_CLINIC,
    "confirm_slot": ConsentScope.SHARE_WITH_CLINIC,
}


def check_role(req: ActionRequest) -> None:
    allowed = ROLE_MATRIX.get(req.action_type)
    if allowed is None or req.actor_role not in allowed:
        raise ForbiddenError(f"Role {req.actor_role} cannot execute {req.action_type}")


async def check_consent(req: ActionRequest, uow: UnitOfWork) -> None:
    scope = CONSENT_REQUIRED_ACTIONS.get(req.action_type)
    if scope is None:
        return
    consent = await uow.cases.latest_consent(req.case_id)
    if consent is None or not consent.granted or consent.revoked_at is not None:
        raise ConsentRequiredError("Active consent required")
    scopes = json.loads(consent.scopes_json)
    if scope.value not in scopes:
        raise ConsentRequiredError(f"Missing consent scope: {scope.value}")


async def check_identity(req: ActionRequest, uow: UnitOfWork) -> None:
    if req.action_type not in {"capture_concern", "confirm_readback"}:
        return
    ident = await uow.cases.latest_identity(req.case_id)
    if ident is not None and ident.status == "wrong_recipient":
        raise ForbiddenError("Identity flagged as wrong recipient")


async def check_care_plan_version(req: ActionRequest, uow: UnitOfWork) -> None:
    if req.expected_care_plan_version is None or req.action_type == "create_case":
        return
    case = await uow.cases.get_case(req.case_id)
    if case is None:
        raise NotFoundError(f"Case {req.case_id} not found")
    if case.care_plan_version != req.expected_care_plan_version:
        raise ConflictError(f"Stale care plan version {req.expected_care_plan_version}")


def check_clinic_facility(actor_role: Role, actor_facility_id: str | None, clinic_id: str) -> None:
    if actor_role == Role.CLINIC_STAFF and actor_facility_id != clinic_id:
        raise ForbiddenError("Clinic staff can only act for their own receiving clinic")
