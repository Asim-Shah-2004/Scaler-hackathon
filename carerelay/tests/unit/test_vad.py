from carerelay.voice.vad import EnergyVad


def test_empty_audio_is_not_speech() -> None:
    assert not EnergyVad().is_speech(b"")
