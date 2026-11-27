import orjson
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from carerelay.actions.registry import (
    ActionContext,
    ActionHandler,
    ActionRequest,
    ActionResult,
    EventPublisher,
)
from carerelay.actions.validators import (
    check_care_plan_version,
    check_consent,
    check_identity,
    check_role,
)
from carerelay.core.clock import Clock, SystemClock
from carerelay.core.errors import ValidationError
from carerelay.core.ids import new_id
from carerelay.persistence.crypto import EnvelopeCrypto
from carerelay.persistence.uow import UnitOfWork


class ActionPipeline:
    def __init__(
        self,
        session_factory: async_sessionmaker[AsyncSession],
        crypto: EnvelopeCrypto,
        handlers: dict[str, ActionHandler],
        clock: Clock | None = None,
        publisher: EventPublisher | None = None,
    ) -> None:
        self._factory = session_factory
        self._crypto = crypto
        self._handlers = handlers
        self._clock = clock or SystemClock()
        self._publisher = publisher

    async def execute(self, req: ActionRequest) -> ActionResult:
        check_role(req)
        handler = self._handlers.get(req.action_type)
        if handler is None:
            raise ValidationError(f"Unknown action: {req.action_type}")
        res, eid, pjson = await self._run_uow(req, handler)
        if self._publisher is not None and eid:
            await self._publisher.publish(res.timeline_seq, eid, req.case_id, req.action_type, pjson)
        return res

    async def _run_uow(
        self, req: ActionRequest, handler: ActionHandler
    ) -> tuple[ActionResult, str, str]:
        now = self._clock.now()
        async with UnitOfWork(self._factory) as uow:
            existing = await uow.timeline.get_idempotency(req.idempotency_key)
            if existing is not None:
                return ActionResult.model_validate_json(existing.response_json), "", ""
            await check_consent(req, uow)
            await check_identity(req, uow)
            await check_care_plan_version(req, uow)
            ctx = ActionContext(uow=uow, crypto=self._crypto, clock=self._clock, now=now)
            result = await handler.handle(req, ctx)
            pjson = orjson.dumps(result.details).decode("utf-8")
            eid = new_id("evt")
            ev = await uow.timeline.append_event(
                eid, req.case_id, req.action_type, req.actor_id, req.actor_role.value, pjson, now
            )
            result.timeline_seq = ev.seq
            uow.timeline.save_idempotency(req.idempotency_key, result.model_dump_json(), now)
            await uow.commit()
            return result, eid, pjson
