import json

from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult, make_result
from carerelay.core.errors import NotFoundError
from carerelay.core.ids import new_id
from carerelay.persistence.schema import CarePlanRow


class ApproveNextStepHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        case = await ctx.uow.cases.get_case(req.case_id)
        if case is None:
            raise NotFoundError(f"Case {req.case_id} not found")
        ver = case.care_plan_version + 1
        case.care_plan_version = ver
        case.status = "in_review"
        case.updated_at = ctx.now
        cp_id = new_id("cp")
        step = req.payload.get("next_step", "refer_to_clinic")
        opts = req.payload.get("facility_options", "clinic_1").split(",")
        ctx.uow.cases.add(
            CarePlanRow(
                id=cp_id, case_id=req.case_id, version=ver, next_step=step,
                approved_by_doctor_id=req.actor_id, approved_at=ctx.now,
                facility_options_json=json.dumps(opts), updated_at=ctx.now,
            )
        )
        return make_result(req, cp_id, ver, next_step=step)
