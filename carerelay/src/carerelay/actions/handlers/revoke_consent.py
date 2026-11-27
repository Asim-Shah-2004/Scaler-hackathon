import json

from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult, make_result
from carerelay.core.errors import NotFoundError
from carerelay.core.ids import new_id
from carerelay.persistence.schema import ConsentRow


class RevokeConsentHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        case = await ctx.uow.cases.get_case(req.case_id)
        if case is None:
            raise NotFoundError(f"Case {req.case_id} not found")
        prev = await ctx.uow.cases.latest_consent(req.case_id)
        ver = (prev.version + 1) if prev else 1
        cid = new_id("cns")
        ctx.uow.cases.add(
            ConsentRow(
                id=cid, case_id=req.case_id, patient_id=case.patient_id, version=ver,
                scopes_json=json.dumps([]), granted=False, revoked_at=ctx.now, recorded_at=ctx.now,
            )
        )
        case.concern_enc = ""
        case.updated_at = ctx.now
        return make_result(req, cid, case.care_plan_version, consent_version=str(ver), revoked="true")
