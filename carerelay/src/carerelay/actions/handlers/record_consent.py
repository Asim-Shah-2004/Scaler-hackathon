import json

from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult, make_result
from carerelay.core.errors import NotFoundError
from carerelay.core.ids import new_id, sha256_hex
from carerelay.domain.facts import FactStatus, FactType
from carerelay.persistence.schema import ConsentRow
from carerelay.persistence.schema_ops import CaseFactRow


def _write_consent_rows(
    ctx: ActionContext, req: ActionRequest, pid: str, ver: int, granted: bool
) -> str:
    cid = new_id("cns")
    scopes = req.payload.get("scopes", "record,process,share_with_clinic").split(",")
    ctx.uow.cases.add(
        ConsentRow(
            id=cid, case_id=req.case_id, patient_id=pid, version=ver,
            scopes_json=json.dumps(scopes), granted=granted, recorded_at=ctx.now,
            utterance_hash=sha256_hex(req.payload.get("utterance", "")),
        )
    )
    st = FactStatus.COMMITTED.value if granted else FactStatus.VOIDED.value
    ctx.uow.facts.add(
        CaseFactRow(
            id=new_id("fact"), case_id=req.case_id, fact_type=FactType.CONSENT_GRANTED.value,
            status=st, value=str(granted).lower(), created_at=ctx.now,
        )
    )
    return cid


class RecordConsentHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        case = await ctx.uow.cases.get_case(req.case_id)
        if case is None:
            raise NotFoundError(f"Case {req.case_id} not found")
        prev = await ctx.uow.cases.latest_consent(req.case_id)
        ver = (prev.version + 1) if prev else 1
        granted = req.payload.get("granted", "true") == "true"
        cid = _write_consent_rows(ctx, req, case.patient_id, ver, granted)
        return make_result(
            req, cid, case.care_plan_version, consent_version=str(ver), granted=str(granted).lower()
        )
