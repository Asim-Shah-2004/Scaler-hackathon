from carerelay.voice.session import VoiceFrame


def test_voice_frame_accepts_epoch() -> None:
    frame = VoiceFrame(kind="audio", epoch=4)
    assert frame.epoch == 4
