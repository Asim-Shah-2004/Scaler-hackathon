from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from carerelay.persistence.schema_ops import CaseFactRow


class FactRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._s = session

    async def list_for_case(self, case_id: str) -> list[CaseFactRow]:
        stmt = (
            select(CaseFactRow)
            .where(CaseFactRow.case_id == case_id)
            .order_by(CaseFactRow.created_at.asc())
        )
        res = await self._s.execute(stmt)
        return list(res.scalars().all())

    async def list_by_epoch(self, case_id: str, epoch: int) -> list[CaseFactRow]:
        stmt = select(CaseFactRow).where(
            CaseFactRow.case_id == case_id,
            CaseFactRow.epoch < epoch,
            CaseFactRow.status == "proposed",
        )
        res = await self._s.execute(stmt)
        return list(res.scalars().all())

    def add(self, row: CaseFactRow) -> None:
        self._s.add(row)
