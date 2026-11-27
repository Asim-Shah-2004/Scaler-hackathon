from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult, make_result
from carerelay.actions.validators import check_clinic_facility
from carerelay.core.errors import NotFoundError, ValidationError
from carerelay.core.ids import new_id
from carerelay.domain.facts import FactStatus, FactType
from carerelay.persistence.schema_ops import CaseFactRow


class RecordVisitCompletedHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        ref = await ctx.uow.referrals.get(req.payload["referral_id"])
        if ref is None:
            raise NotFoundError("Referral not found")
        check_clinic_facility(req.actor_role, req.actor_facility_id, ref.receiving_clinic_id)
        visit_date = req.payload.get("visit_date", "")
        if not visit_date:
            raise ValidationError("visit_date is required")
        ref.status, ref.visit_date, ref.updated_at = "completed", visit_date, ctx.now
        case = await ctx.uow.cases.get_case(req.case_id)
        if case is not None:
            case.status, case.updated_at = "completed", ctx.now
        ctx.uow.facts.add(
            CaseFactRow(
                id=new_id("fact"), case_id=req.case_id, fact_type=FactType.VISIT_COMPLETED.value,
                status=FactStatus.COMMITTED.value, value=visit_date, owner_id=req.actor_id,
                created_at=ctx.now,
            )
        )
        return make_result(req, ref.id, case.care_plan_version if case else 1, visit_date=visit_date)
