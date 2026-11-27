from carerelay.realtime.protocol import StreamEvent


def test_stream_event_model() -> None:
    event = StreamEvent(event_id="e1", seq=1, case_id="c1", event_type="test")
    assert event.seq == 1
