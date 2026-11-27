from carerelay.voice.segmenter import segment_text


def test_segmenter_splits_speakable_chunks() -> None:
    assert segment_text("Namaste. Aap theek hain?") == ["Namaste.", "Aap theek hain?"]
