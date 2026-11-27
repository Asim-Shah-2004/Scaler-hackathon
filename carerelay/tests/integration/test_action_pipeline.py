import os

import pytest

from carerelay.actions.handlers.catalog import build_handler_map
from carerelay.actions.pipeline import ActionPipeline
from carerelay.actions.registry import ActionRequest
from carerelay.core.clock import FakeClock
from carerelay.core.errors import ConflictError, ConsentRequiredError, ForbiddenError
from carerelay.domain.roles import Role
from carerelay.persistence.crypto import EnvelopeCrypto
from carerelay.persistence.engine import build_engine, build_session_factory
from carerelay.persistence.schema import Base
from carerelay.persistence.uow import UnitOfWork


async def _make_pipeline() -> ActionPipeline:
    engine = build_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    return ActionPipeline(
        build_session_factory(engine), EnvelopeCrypto(os.urandom(32)),
        build_handler_map(), clock=FakeClock(),
    )


def _req(action: str, key: str, role: Role = Role.COORDINATOR, **kw: object) -> ActionRequest:
    fac = kw.get("actor_facility_id")
    ver = kw.get("expected_care_plan_version")
    payload = kw.get("payload", {})
    return ActionRequest(
        action_type=action, case_id="c1", actor_id=str(kw.get("actor_id", "u1")),
        actor_role=role, actor_facility_id=str(fac) if isinstance(fac, str) else None,
        idempotency_key=key, expected_care_plan_version=int(ver) if isinstance(ver, int) else None,
        payload=payload if isinstance(payload, dict) else {},
    )


async def _setup_consented_case(pipe: ActionPipeline) -> str:
    r1 = await pipe.execute(_req("create_case", "k1", payload={"patient_id": "p1"}))
    r1_dup = await pipe.execute(_req("create_case", "k1"))
    assert r1.timeline_seq == r1_dup.timeline_seq
    with pytest.raises(ConsentRequiredError):
        await pipe.execute(_req("capture_concern", "k0", Role.PATIENT_SESSION))
    await pipe.execute(_req("record_consent", "k2", Role.PATIENT_SESSION))
    card = await pipe.execute(
        _req("capture_concern", "k3", Role.PATIENT_SESSION, payload={"concern_text": "pain"})
    )
    await pipe.execute(
        _req("confirm_readback", "k4", Role.PATIENT_SESSION, payload={"card_id": card.entity_id})
    )
    return card.entity_id


async def _run_referral_flow(pipe: ActionPipeline) -> None:
    ref = await pipe.execute(
        _req("create_referral", "k6", payload={"receiving_clinic_id": "clinic_1"})
    )
    with pytest.raises(ForbiddenError):
        await pipe.execute(
            _req("record_visit_completed", "kbad", Role.DOCTOR, payload={"referral_id": ref.entity_id})
        )
    p = {"referral_id": ref.entity_id}
    await pipe.execute(_req("clinic_accept", "k7", Role.CLINIC_STAFF, actor_facility_id="clinic_1", payload=p))
    ps = {"referral_id": ref.entity_id, "slot_iso": "2026-01-08T10:00"}
    await pipe.execute(_req("confirm_slot", "k8", Role.CLINIC_STAFF, actor_facility_id="clinic_1", payload=ps))
    pv = {"referral_id": ref.entity_id, "visit_date": "2026-01-08"}
    done = await pipe.execute(_req("record_visit_completed", "k9", Role.CLINIC_STAFF, actor_facility_id="clinic_1", payload=pv))
    assert done.details["visit_date"] == "2026-01-08"


async def test_end_to_end_action_chain_and_guards() -> None:
    pipe = await _make_pipeline()
    await _setup_consented_case(pipe)
    await pipe.execute(_req("approve_next_step", "k5", Role.DOCTOR, expected_care_plan_version=1))
    with pytest.raises(ConflictError):
        await pipe.execute(_req("approve_next_step", "k5s", Role.DOCTOR, expected_care_plan_version=1))
    await _run_referral_flow(pipe)


async def test_uow_rollback_leaves_no_orphan_rows() -> None:
    engine = build_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = build_session_factory(engine)
    async with UnitOfWork(factory) as uow:
        await uow.timeline.append_event("e1", "c1", "test", "u1", "admin", "{}", FakeClock().now())
        await uow.rollback()
    async with UnitOfWork(factory) as uow:
        assert await uow.timeline.max_seq() == 0
