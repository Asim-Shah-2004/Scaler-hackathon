from carerelay.persistence.outbox import compute_backoff_with_jitter


def test_outbox_backoff_is_bounded() -> None:
    delay = compute_backoff_with_jitter(20)
    assert delay.total_seconds() <= 60.0
