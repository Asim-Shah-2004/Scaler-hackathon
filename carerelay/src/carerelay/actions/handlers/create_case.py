from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult, make_result
from carerelay.core.ids import new_id
from carerelay.persistence.schema import CaseRow, PatientRow


class CreateCaseHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        pid = req.payload.get("patient_id") or new_id("pat")
        if await ctx.uow.cases.get_patient(pid) is None:
            shared = req.payload.get("shared_phone", "false") == "true"
            ctx.uow.cases.add(
                PatientRow(id=pid, preferred_language=req.payload.get("language", "hi"), shared_phone=shared)
            )
        ctx.uow.cases.add(
            CaseRow(
                id=req.case_id, patient_id=pid,
                origin_hospital_id=req.payload.get("origin_hospital_id", "hosp_1"),
                assigned_coordinator_id=req.payload.get("coordinator_id", "coord_1"),
                status="open", care_plan_version=1,
                wrapped_dek=ctx.crypto.generate_wrapped_dek(),
                created_at=ctx.now, updated_at=ctx.now,
            )
        )
        return make_result(req, req.case_id, 1, patient_id=pid)
