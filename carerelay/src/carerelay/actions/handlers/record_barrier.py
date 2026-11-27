from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult, make_result
from carerelay.core.errors import NotFoundError
from carerelay.core.ids import new_id
from carerelay.domain.facts import FactStatus, FactType
from carerelay.persistence.schema_ops import CaseFactRow


class RecordBarrierHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        case = await ctx.uow.cases.get_case(req.case_id)
        if case is None:
            raise NotFoundError(f"Case {req.case_id} not found")
        barrier = req.payload.get("barrier_category", "other")
        case.barrier_category = barrier
        case.updated_at = ctx.now
        fid = new_id("fact")
        ctx.uow.facts.add(
            CaseFactRow(
                id=fid, case_id=req.case_id, fact_type=FactType.BARRIER_CONFIRMED.value,
                status=FactStatus.COMMITTED.value, value=barrier, created_at=ctx.now,
            )
        )
        return make_result(req, fid, case.care_plan_version, barrier_category=barrier)
