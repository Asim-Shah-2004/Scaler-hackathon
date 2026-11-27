from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from carerelay.persistence.schema import CarePlanRow, CaseRow, ConsentRow, FacilityRow, PatientRow
from carerelay.persistence.schema_ops import AuditLogRow, IdentityCheckRow


class CaseRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._s = session

    async def get_case(self, case_id: str) -> CaseRow | None:
        res = await self._s.execute(select(CaseRow).where(CaseRow.id == case_id))
        return res.scalar_one_or_none()

    async def list_cases(self, status: str | None = None) -> list[CaseRow]:
        stmt = select(CaseRow).order_by(CaseRow.created_at.desc())
        if status:
            stmt = stmt.where(CaseRow.status == status)
        res = await self._s.execute(stmt)
        return list(res.scalars().all())

    async def get_patient(self, patient_id: str) -> PatientRow | None:
        res = await self._s.execute(select(PatientRow).where(PatientRow.id == patient_id))
        return res.scalar_one_or_none()

    async def get_facility(self, facility_id: str) -> FacilityRow | None:
        res = await self._s.execute(select(FacilityRow).where(FacilityRow.id == facility_id))
        return res.scalar_one_or_none()

    async def latest_consent(self, case_id: str) -> ConsentRow | None:
        stmt = (
            select(ConsentRow)
            .where(ConsentRow.case_id == case_id)
            .order_by(ConsentRow.version.desc())
            .limit(1)
        )
        res = await self._s.execute(stmt)
        return res.scalar_one_or_none()

    async def latest_care_plan(self, case_id: str) -> CarePlanRow | None:
        stmt = (
            select(CarePlanRow)
            .where(CarePlanRow.case_id == case_id)
            .order_by(CarePlanRow.version.desc())
            .limit(1)
        )
        res = await self._s.execute(stmt)
        return res.scalar_one_or_none()

    async def latest_identity(self, case_id: str) -> IdentityCheckRow | None:
        stmt = (
            select(IdentityCheckRow)
            .where(IdentityCheckRow.case_id == case_id)
            .order_by(IdentityCheckRow.checked_at.desc())
            .limit(1)
        )
        res = await self._s.execute(stmt)
        return res.scalar_one_or_none()

    def add(self, row: object) -> None:
        self._s.add(row)

    def add_audit(self, row: AuditLogRow) -> None:
        self._s.add(row)
