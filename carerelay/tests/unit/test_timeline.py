from datetime import UTC, datetime

from carerelay.domain.timeline import HashChainedEvent


def test_timeline_event_model_exists() -> None:
    event = HashChainedEvent(
        id="e1",
        seq=1,
        case_id="c1",
        event_type="test",
        actor_id="u1",
        actor_role="admin",
        prev_hash="",
        event_hash="",
        payload_json="{}",
        created_at=datetime.now(UTC),
    )
    assert event.seq == 1
