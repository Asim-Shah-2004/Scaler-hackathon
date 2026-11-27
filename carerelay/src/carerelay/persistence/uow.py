from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from carerelay.persistence.repositories.cards import CardRepository
from carerelay.persistence.repositories.cases import CaseRepository
from carerelay.persistence.repositories.ledger import FactRepository
from carerelay.persistence.repositories.referrals import ReferralRepository
from carerelay.persistence.repositories.timeline import TimelineRepository


class UnitOfWork:
    def __init__(self, session_factory: async_sessionmaker[AsyncSession]) -> None:
        self._factory = session_factory
        self._session: AsyncSession | None = None
        self.cases: CaseRepository
        self.referrals: ReferralRepository
        self.cards: CardRepository
        self.facts: FactRepository
        self.timeline: TimelineRepository

    async def __aenter__(self) -> "UnitOfWork":
        self._session = self._factory()
        self.cases = CaseRepository(self._session)
        self.referrals = ReferralRepository(self._session)
        self.cards = CardRepository(self._session)
        self.facts = FactRepository(self._session)
        self.timeline = TimelineRepository(self._session)
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: object,
    ) -> None:
        if self._session is None:
            return
        if exc_type is not None:
            await self._session.rollback()
        await self._session.close()

    @property
    def session(self) -> AsyncSession:
        if self._session is None:
            raise RuntimeError("UnitOfWork not entered")
        return self._session

    async def commit(self) -> None:
        await self.session.commit()

    async def rollback(self) -> None:
        await self.session.rollback()
