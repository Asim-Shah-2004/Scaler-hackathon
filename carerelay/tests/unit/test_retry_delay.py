from carerelay.workers.retry import retry_delay


def test_retry_delay_is_bounded() -> None:
    assert retry_delay(0) == 1.0
    assert retry_delay(10) == 60.0
