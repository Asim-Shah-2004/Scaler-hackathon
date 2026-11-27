import json
from datetime import timedelta

from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult, make_result
from carerelay.core.ids import new_id
from carerelay.domain.roles import Role
from carerelay.persistence.schema_ops import ActionCardRow


class HumanHandoffHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        case = await ctx.uow.cases.get_case(req.case_id)
        coord = case.assigned_coordinator_id if case else "coord_1"
        card_id = new_id("card")
        reason = req.payload.get("reason", "patient_requested")
        penc = ctx.crypto.encrypt_field(case.wrapped_dek, json.dumps({"reason": reason})) if case else ""
        ctx.uow.cards.add(
            ActionCardRow(
                id=card_id, case_id=req.case_id, card_type="human_handoff",
                status="confirmable", tentative=False, provenance="final",
                owner_id=coord, owner_role=Role.COORDINATOR.value,
                deadline_at=ctx.now + timedelta(minutes=15),
                care_plan_version=case.care_plan_version if case else 1,
                payload_enc=penc, created_at=ctx.now,
            )
        )
        return make_result(req, card_id, case.care_plan_version if case else 1, reason=reason, owner_id=coord)
