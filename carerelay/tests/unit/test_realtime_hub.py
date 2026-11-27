from carerelay.realtime.hub import RealtimeHub


def test_realtime_hub_deduplicates_sequence() -> None:
    hub = RealtimeHub()
    hub.publish(1, "c1", {"event_id": "e1"})
    hub.publish(1, "c1", {"event_id": "e1"})
    assert len(hub.replay("c1", 0)) == 1
