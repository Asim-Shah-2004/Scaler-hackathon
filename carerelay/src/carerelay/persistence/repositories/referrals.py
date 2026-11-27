from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from carerelay.persistence.schema import ReferralRow
from carerelay.persistence.schema_ops import AppointmentRow, SlotHoldRow


class ReferralRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._s = session

    async def get(self, referral_id: str) -> ReferralRow | None:
        res = await self._s.execute(select(ReferralRow).where(ReferralRow.id == referral_id))
        return res.scalar_one_or_none()

    async def list_all(self, status: str | None = None) -> list[ReferralRow]:
        stmt = select(ReferralRow).order_by(ReferralRow.created_at.desc())
        if status:
            stmt = stmt.where(ReferralRow.status == status)
        res = await self._s.execute(stmt)
        return list(res.scalars().all())

    async def list_overdue(self, now: datetime) -> list[ReferralRow]:
        stmt = select(ReferralRow).where(
            ReferralRow.status != "completed",
            ReferralRow.deadline_at < now,
        )
        res = await self._s.execute(stmt)
        return list(res.scalars().all())

    async def get_appointment(self, appointment_id: str) -> AppointmentRow | None:
        res = await self._s.execute(
            select(AppointmentRow).where(AppointmentRow.id == appointment_id)
        )
        return res.scalar_one_or_none()

    async def list_appointments_for_case(self, case_id: str) -> list[AppointmentRow]:
        stmt = select(AppointmentRow).where(AppointmentRow.case_id == case_id)
        res = await self._s.execute(stmt)
        return list(res.scalars().all())

    async def list_holds_for_clinic(self, clinic_id: str) -> list[SlotHoldRow]:
        stmt = select(SlotHoldRow).where(SlotHoldRow.clinic_id == clinic_id)
        res = await self._s.execute(stmt)
        return list(res.scalars().all())

    def add(self, row: object) -> None:
        self._s.add(row)
