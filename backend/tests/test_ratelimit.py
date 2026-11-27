from app.core.ratelimit import TokenBucket


def test_bucket_allows_burst_then_blocks():
    bucket = TokenBucket(capacity=3, refill_per_second=0)
    assert [bucket.allow("u") for _ in range(4)] == [True, True, True, False]
    assert bucket.allow("other") is True


def test_bucket_refills_over_time(monkeypatch):
    clock = iter([0.0, 0.0, 10.0])
    monkeypatch.setattr("app.core.ratelimit.time.monotonic", lambda: next(clock))
    bucket = TokenBucket(capacity=1, refill_per_second=0.2)
    assert bucket.allow("u") is True
    assert bucket.allow("u") is False
    assert bucket.allow("u") is True
