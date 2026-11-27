from datetime import timedelta

import orjson

from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult, make_result
from carerelay.core.errors import ForbiddenError, NotFoundError
from carerelay.core.ids import new_id
from carerelay.domain.roles import Role
from carerelay.persistence.schema import ReferralRow
from carerelay.persistence.schema_ops import OutboxJobRow


def _add_referral_and_job(
    ctx: ActionContext, req: ActionRequest, hosp_id: str, ref_id: str, clinic_id: str
) -> None:
    ctx.uow.referrals.add(
        ReferralRow(
            id=ref_id, case_id=req.case_id, origin_hospital_id=hosp_id,
            receiving_clinic_id=clinic_id, status="queued",
            owner_id=req.payload.get("hospital_owner_id", "hosp_staff_1"),
            owner_role=Role.HOSPITAL_STAFF.value, deadline_at=ctx.now + timedelta(hours=12),
            created_at=ctx.now, updated_at=ctx.now,
        )
    )
    payload = orjson.dumps({"referral_id": ref_id, "clinic_id": clinic_id}).decode("utf-8")
    ctx.uow.timeline.enqueue_outbox(
        OutboxJobRow(
            id=new_id("job"), job_type="dispatch_referral", idempotency_key=f"dispatch:{ref_id}",
            payload_json=payload, next_attempt_at=ctx.now, created_at=ctx.now,
        )
    )


class CreateReferralHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        case = await ctx.uow.cases.get_case(req.case_id)
        if case is None:
            raise NotFoundError(f"Case {req.case_id} not found")
        cp = await ctx.uow.cases.latest_care_plan(req.case_id)
        if cp is None or cp.approved_by_doctor_id is None:
            raise ForbiddenError("Doctor approval required")
        ref_id = req.payload.get("referral_id") or new_id("ref")
        clinic_id = req.payload.get("receiving_clinic_id", "clinic_1")
        _add_referral_and_job(ctx, req, case.origin_hospital_id, ref_id, clinic_id)
        case.status = "referred"
        case.updated_at = ctx.now
        return make_result(
            req, ref_id, case.care_plan_version, referral_id=ref_id, clinic_id=clinic_id
        )
