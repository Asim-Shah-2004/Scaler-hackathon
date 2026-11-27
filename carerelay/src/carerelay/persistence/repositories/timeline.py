from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from carerelay.domain.timeline import compute_event_hash
from carerelay.persistence.schema_ops import IdempotencyRow, OutboxJobRow, TimelineEventRow


class TimelineRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._s = session

    async def last_event(self) -> TimelineEventRow | None:
        stmt = select(TimelineEventRow).order_by(TimelineEventRow.seq.desc()).limit(1)
        res = await self._s.execute(stmt)
        return res.scalar_one_or_none()

    async def list_for_case(self, case_id: str) -> list[TimelineEventRow]:
        stmt = (
            select(TimelineEventRow)
            .where(TimelineEventRow.case_id == case_id)
            .order_by(TimelineEventRow.seq.asc())
        )
        res = await self._s.execute(stmt)
        return list(res.scalars().all())

    async def list_after_seq(self, last_seq: int, limit: int = 200) -> list[TimelineEventRow]:
        stmt = (
            select(TimelineEventRow)
            .where(TimelineEventRow.seq > last_seq)
            .order_by(TimelineEventRow.seq.asc())
            .limit(limit)
        )
        res = await self._s.execute(stmt)
        return list(res.scalars().all())

    async def append_event(
        self, event_id: str, case_id: str, event_type: str, actor_id: str,
        actor_role: str, payload_json: str, created_at: datetime,
    ) -> TimelineEventRow:
        prev = await self.last_event()
        seq = (prev.seq + 1) if prev else 1
        prev_hash = prev.event_hash if prev else "GENESIS"
        eh = compute_event_hash(seq, case_id, event_type, actor_id, payload_json, prev_hash)
        row = TimelineEventRow(
            id=event_id, seq=seq, case_id=case_id, event_type=event_type, actor_id=actor_id,
            actor_role=actor_role, payload_json=payload_json, prev_hash=prev_hash,
            event_hash=eh, created_at=created_at,
        )
        self._s.add(row)
        return row

    async def get_idempotency(self, key: str) -> IdempotencyRow | None:
        res = await self._s.execute(select(IdempotencyRow).where(IdempotencyRow.key == key))
        return res.scalar_one_or_none()

    def save_idempotency(self, key: str, response_json: str, created_at: datetime) -> None:
        self._s.add(IdempotencyRow(key=key, response_json=response_json, created_at=created_at))

    def enqueue_outbox(self, job: OutboxJobRow) -> None:
        self._s.add(job)

    async def max_seq(self) -> int:
        res = await self._s.execute(select(func.max(TimelineEventRow.seq)))
        val = res.scalar_one_or_none()
        return int(val) if val is not None else 0
