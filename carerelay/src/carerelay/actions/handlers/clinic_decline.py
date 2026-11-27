from datetime import timedelta

from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult
from carerelay.actions.validators import check_clinic_facility
from carerelay.core.errors import NotFoundError
from carerelay.domain.roles import Role


class ClinicDeclineHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        ref = await ctx.uow.referrals.get(req.payload["referral_id"])
        if ref is None:
            raise NotFoundError("Referral not found")
        check_clinic_facility(req.actor_role, req.actor_facility_id, ref.receiving_clinic_id)
        case = await ctx.uow.cases.get_case(req.case_id)
        coord = case.assigned_coordinator_id if case else "coord_1"
        ref.status = "failed"
        ref.owner_id = coord
        ref.owner_role = Role.COORDINATOR.value
        ref.deadline_at = ctx.now + timedelta(hours=4)
        ref.updated_at = ctx.now
        return ActionResult(
            action_type=req.action_type,
            case_id=req.case_id,
            entity_id=ref.id,
            timeline_seq=0,
            care_plan_version=case.care_plan_version if case else 1,
            details={"referral_id": ref.id, "status": "failed", "owner_id": coord},
        )
