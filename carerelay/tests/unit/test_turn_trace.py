from carerelay.telemetry.trace import TurnTrace


def test_turn_trace_tracks_epoch() -> None:
    trace = TurnTrace(call_id="call-1", epoch=3)
    assert trace.epoch == 3
