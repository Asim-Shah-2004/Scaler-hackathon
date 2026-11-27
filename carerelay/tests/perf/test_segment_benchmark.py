from carerelay.voice.segmenter import segment_text


def test_segment_benchmark_smoke() -> None:
    chunks = segment_text("Hello! Aap theek hain?")
    assert len(chunks) == 2
