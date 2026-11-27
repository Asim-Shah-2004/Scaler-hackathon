from datetime import timedelta

from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult, make_result
from carerelay.actions.validators import check_clinic_facility
from carerelay.core.errors import NotFoundError
from carerelay.core.ids import new_id
from carerelay.domain.facts import FactStatus, FactType
from carerelay.domain.roles import Role
from carerelay.persistence.schema_ops import CaseFactRow


class ClinicAcceptHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        ref = await ctx.uow.referrals.get(req.payload["referral_id"])
        if ref is None:
            raise NotFoundError("Referral not found")
        check_clinic_facility(req.actor_role, req.actor_facility_id, ref.receiving_clinic_id)
        ref.status = "accepted"
        ref.owner_id = req.actor_id
        ref.owner_role = Role.CLINIC_STAFF.value
        ref.deadline_at = ctx.now + timedelta(hours=24)
        ref.updated_at = ctx.now
        ctx.uow.facts.add(
            CaseFactRow(
                id=new_id("fact"), case_id=req.case_id, fact_type=FactType.REFERRAL_ACCEPTED.value,
                status=FactStatus.COMMITTED.value, value=ref.receiving_clinic_id,
                owner_id=req.actor_id, created_at=ctx.now,
            )
        )
        return make_result(req, ref.id, 1, referral_id=ref.id, status="accepted")
