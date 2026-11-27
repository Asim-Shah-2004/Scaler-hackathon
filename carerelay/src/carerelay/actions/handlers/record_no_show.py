from datetime import timedelta

from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult, make_result
from carerelay.core.errors import NotFoundError
from carerelay.domain.roles import Role


class RecordNoShowHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        ref = await ctx.uow.referrals.get(req.payload["referral_id"])
        if ref is None:
            raise NotFoundError("Referral not found")
        case = await ctx.uow.cases.get_case(req.case_id)
        coord = case.assigned_coordinator_id if case else "coord_1"
        ref.status = "missed"
        ref.owner_id = coord
        ref.owner_role = Role.COORDINATOR.value
        ref.deadline_at = ctx.now + timedelta(hours=6)
        ref.updated_at = ctx.now
        appt_id = req.payload.get("appointment_id")
        if appt_id:
            appt = await ctx.uow.referrals.get_appointment(appt_id)
            if appt is not None:
                appt.status = "no_show"
                appt.updated_at = ctx.now
        return make_result(req, ref.id, case.care_plan_version if case else 1, status="missed", owner_id=coord)
