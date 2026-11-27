from carerelay.voice.playback import playback_flush


def test_playback_flush_carries_epoch() -> None:
    assert playback_flush(7)["epoch"] == 7
