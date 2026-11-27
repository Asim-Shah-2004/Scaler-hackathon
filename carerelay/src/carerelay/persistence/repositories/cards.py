from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from carerelay.persistence.schema_ops import ActionCardRow


class CardRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._s = session

    async def get(self, card_id: str) -> ActionCardRow | None:
        res = await self._s.execute(select(ActionCardRow).where(ActionCardRow.id == card_id))
        return res.scalar_one_or_none()

    async def list_for_case(self, case_id: str) -> list[ActionCardRow]:
        stmt = (
            select(ActionCardRow)
            .where(ActionCardRow.case_id == case_id)
            .order_by(ActionCardRow.created_at.desc())
        )
        res = await self._s.execute(stmt)
        return list(res.scalars().all())

    async def list_all(self, status: str | None = None) -> list[ActionCardRow]:
        stmt = select(ActionCardRow).order_by(ActionCardRow.created_at.desc())
        if status:
            stmt = stmt.where(ActionCardRow.status == status)
        res = await self._s.execute(stmt)
        return list(res.scalars().all())

    async def list_stale_tentative(self, now: datetime) -> list[ActionCardRow]:
        stmt = select(ActionCardRow).where(
            ActionCardRow.status == "tentative",
            ActionCardRow.deadline_at < now,
        )
        res = await self._s.execute(stmt)
        return list(res.scalars().all())

    def add(self, row: ActionCardRow) -> None:
        self._s.add(row)
