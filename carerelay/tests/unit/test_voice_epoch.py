from carerelay.voice.epoch import EpochController


def test_epoch_interrupt_increments_monotonically() -> None:
    epoch = EpochController()
    assert epoch.current() == 0
    assert epoch.interrupt() == 1
    assert epoch.interrupt() == 2
