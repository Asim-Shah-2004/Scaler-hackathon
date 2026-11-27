from carerelay.workers.dispatcher import OutboxDispatcher


def test_dispatcher_deduplicates_idempotency_key() -> None:
    dispatcher = OutboxDispatcher()
    assert dispatcher.dispatch("job-1")
    assert not dispatcher.dispatch("job-1")
