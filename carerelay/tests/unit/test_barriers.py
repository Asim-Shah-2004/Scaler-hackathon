from carerelay.conversation.barriers import classify_barrier


def test_barrier_transport_classification() -> None:
    assert classify_barrier("bus ka problem hai") == "transport"
