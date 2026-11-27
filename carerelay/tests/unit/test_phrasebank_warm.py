from carerelay.voice.phrasebank import Phrasebank


def test_phrasebank_warm_loads_cache() -> None:
    assert Phrasebank().warm() > 0
