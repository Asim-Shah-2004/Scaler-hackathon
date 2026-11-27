from datetime import UTC, datetime

from carerelay.workers.sweeper import escalation_deadline, escalate_owner


def test_sweeper_escalation_ladder() -> None:
    assert escalate_owner(0) == ("coordinator", "coordinator")
    assert escalate_owner(1) == ("senior_coordinator", "senior_coordinator")
    assert escalate_owner(2) == ("hospital_admin", "admin")


def test_sweeper_deadline_is_time_boxed() -> None:
    now = datetime.now(UTC)
    assert escalation_deadline(now, 0) > now
