from datetime import timedelta

from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult
from carerelay.core.errors import NotFoundError


class ReassignOwnerHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        ref = await ctx.uow.referrals.get(req.payload["referral_id"])
        if ref is None:
            raise NotFoundError("Referral not found")
        ref.owner_id = req.payload["new_owner_id"]
        ref.owner_role = req.payload["new_owner_role"]
        hours = int(req.payload.get("deadline_hours", "4"))
        ref.deadline_at = ctx.now + timedelta(hours=hours)
        ref.updated_at = ctx.now
        return ActionResult(
            action_type=req.action_type,
            case_id=req.case_id,
            entity_id=ref.id,
            timeline_seq=0,
            care_plan_version=1,
            details={"referral_id": ref.id, "owner_id": ref.owner_id},
        )
