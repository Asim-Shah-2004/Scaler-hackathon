import json
from datetime import timedelta

from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult, make_result
from carerelay.core.errors import NotFoundError
from carerelay.core.ids import new_id
from carerelay.domain.roles import Role
from carerelay.persistence.schema_ops import ActionCardRow


def _build_card(
    cid: str, req: ActionRequest, ctx: ActionContext, owner: str, ver: int, tent: bool, penc: str
) -> ActionCardRow:
    return ActionCardRow(
        id=cid, case_id=req.case_id, card_type="concern_capture",
        status="tentative" if tent else "confirmable", tentative=tent,
        provenance="tentative" if tent else "final", owner_id=owner,
        owner_role=Role.COORDINATOR.value, deadline_at=ctx.now + timedelta(hours=4),
        care_plan_version=ver, epoch=int(req.payload.get("epoch", "0")),
        payload_enc=penc, created_at=ctx.now,
    )


class CaptureConcernHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        case = await ctx.uow.cases.get_case(req.case_id)
        if case is None:
            raise NotFoundError(f"Case {req.case_id} not found")
        text = req.payload.get("concern_text", "")
        case.concern_enc = ctx.crypto.encrypt_field(case.wrapped_dek, text)
        case.updated_at = ctx.now
        tent = req.payload.get("tentative", "true") == "true"
        cid = new_id("card")
        penc = ctx.crypto.encrypt_field(case.wrapped_dek, json.dumps({"concern": text}))
        ctx.uow.cards.add(
            _build_card(cid, req, ctx, case.assigned_coordinator_id, case.care_plan_version, tent, penc)
        )
        return make_result(req, cid, case.care_plan_version, tentative=str(tent).lower())
