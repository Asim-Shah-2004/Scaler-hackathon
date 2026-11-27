from collections.abc import AsyncIterator

from fastapi import Request

from carerelay.persistence.uow import UnitOfWork


async def unit_of_work(request: Request) -> AsyncIterator[UnitOfWork]:
    factory = request.app.state.factory
    async with UnitOfWork(factory) as uow:
        yield uow
