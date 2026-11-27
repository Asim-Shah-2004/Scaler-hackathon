from carerelay.core.clock import FakeClock


def test_fake_clock_advances() -> None:
    clock = FakeClock()
    clock.advance(5)
    assert clock.monotonic_ms() == 5000
