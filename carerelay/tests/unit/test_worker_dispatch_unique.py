from carerelay.workers.dispatcher import OutboxDispatcher


def test_worker_dispatch_unique_keys() -> None:
    dispatcher = OutboxDispatcher()
    assert dispatcher.dispatch("job-a")
    assert dispatcher.dispatch("job-b")
