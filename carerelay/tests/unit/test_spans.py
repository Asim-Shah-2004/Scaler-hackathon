from carerelay.telemetry.spans import TraceSpan


def test_trace_span_accepts_name() -> None:
    span = TraceSpan("vad")
    assert span.name == "vad"
