from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult, make_result
from carerelay.core.errors import NotFoundError
from carerelay.core.ids import new_id
from carerelay.domain.facts import FactStatus, FactType
from carerelay.persistence.schema_ops import CaseFactRow


class SetCallbackTimeHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        case = await ctx.uow.cases.get_case(req.case_id)
        if case is None:
            raise NotFoundError(f"Case {req.case_id} not found")
        win = req.payload.get("callback_window", "10:00-12:00")
        case.callback_window = win
        case.updated_at = ctx.now
        fid = new_id("fact")
        ctx.uow.facts.add(
            CaseFactRow(
                id=fid, case_id=req.case_id, fact_type=FactType.CALLBACK_TIME_CONFIRMED.value,
                status=FactStatus.COMMITTED.value, value=win,
                owner_id=case.assigned_coordinator_id, next_update_window=win, created_at=ctx.now,
            )
        )
        return make_result(req, fid, case.care_plan_version, callback_window=win)
