from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult, make_result
from carerelay.core.errors import NotFoundError
from carerelay.core.ids import new_id
from carerelay.domain.facts import FactStatus, FactType
from carerelay.persistence.schema_ops import CaseFactRow


class ConfirmReadbackHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        case = await ctx.uow.cases.get_case(req.case_id)
        if case is None:
            raise NotFoundError(f"Case {req.case_id} not found")
        card_id = req.payload.get("card_id", "")
        card = await ctx.uow.cards.get(card_id) if card_id else None
        if card is not None:
            card.tentative = False
            card.provenance = "final"
            ok = req.payload.get("confirmed", "true") == "true"
            card.status = "confirmable" if ok else "superseded"
        fid = new_id("fact")
        ctx.uow.facts.add(
            CaseFactRow(
                id=fid, case_id=req.case_id, fact_type=FactType.CONCERN_CONFIRMED.value,
                status=FactStatus.COMMITTED.value, value=req.payload.get("slot_value", "confirmed"),
                epoch=int(req.payload.get("epoch", "0")), created_at=ctx.now,
            )
        )
        return make_result(req, fid, case.care_plan_version, card_id=card_id)
