from carerelay.persistence.outbox import compute_backoff_with_jitter


def test_outbox_attempt_bound_is_configured() -> None:
    assert compute_backoff_with_jitter(100).total_seconds() <= 60.0
