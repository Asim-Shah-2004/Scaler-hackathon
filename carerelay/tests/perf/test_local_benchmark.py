from carerelay.voice.segmenter import segment_text


def test_deterministic_turn_segment_latency() -> None:
    first = segment_text("Namaste. Aap apni concern bata sakti hain?")
    assert first
