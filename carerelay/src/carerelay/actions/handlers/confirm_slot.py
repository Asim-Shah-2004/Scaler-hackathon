from datetime import timedelta

from carerelay.actions.registry import ActionContext, ActionRequest, ActionResult, make_result
from carerelay.actions.validators import check_clinic_facility
from carerelay.core.errors import NotFoundError
from carerelay.core.ids import new_id
from carerelay.domain.facts import FactStatus, FactType
from carerelay.persistence.schema_ops import AppointmentRow, CaseFactRow


def _add_appt_and_fact(
    ctx: ActionContext, req: ActionRequest, clinic_id: str, ref_id: str, slot_iso: str
) -> str:
    appt_id = new_id("appt")
    ctx.uow.referrals.add(
        AppointmentRow(
            id=appt_id, case_id=req.case_id, referral_id=ref_id, clinic_id=clinic_id,
            slot_iso=slot_iso, status="confirmed", confirmed_by_clinic_staff_id=req.actor_id,
            created_at=ctx.now, updated_at=ctx.now,
        )
    )
    ctx.uow.facts.add(
        CaseFactRow(
            id=new_id("fact"), case_id=req.case_id,
            fact_type=FactType.APPOINTMENT_CONFIRMED.value,
            status=FactStatus.COMMITTED.value, value=f"{clinic_id}@{slot_iso}",
            owner_id=req.actor_id, created_at=ctx.now,
        )
    )
    return appt_id


class ConfirmSlotHandler:
    async def handle(self, req: ActionRequest, ctx: ActionContext) -> ActionResult:
        ref = await ctx.uow.referrals.get(req.payload["referral_id"])
        if ref is None:
            raise NotFoundError("Referral not found")
        check_clinic_facility(req.actor_role, req.actor_facility_id, ref.receiving_clinic_id)
        slot_iso = req.payload["slot_iso"]
        appt_id = _add_appt_and_fact(ctx, req, ref.receiving_clinic_id, ref.id, slot_iso)
        ref.status = "booked"
        ref.deadline_at = ctx.now + timedelta(days=3)
        ref.updated_at = ctx.now
        return make_result(req, appt_id, 1, appointment_id=appt_id, slot_iso=slot_iso)
