from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field

from carerelay.core.clock import Clock, SystemClock


@dataclass(slots=True)
class SpanRecord:
    stage: str
    call_id: str
    duration_ms: float
    started_ms: float


@dataclass(slots=True)
class FlightRecorder:
    clock: Clock = field(default_factory=SystemClock)
    traces: dict[str, list[SpanRecord]] = field(default_factory=dict)

    @contextmanager
    def span(self, stage: str, call_id: str) -> Iterator[None]:
        start = self.clock.monotonic_ms()
        try:
            yield
        finally:
            elapsed = max(0.0, self.clock.monotonic_ms() - start)
            self.record(stage, call_id, elapsed, start)

    def record(self, stage: str, call_id: str, duration_ms: float, started_ms: float = 0.0) -> None:
        bucket = self.traces.setdefault(call_id, [])
        if len(bucket) >= 256:
            bucket.pop(0)
        rec = SpanRecord(
            stage=stage, call_id=call_id, duration_ms=duration_ms, started_ms=started_ms
        )
        bucket.append(rec)


@dataclass(frozen=True, slots=True)
class TraceSpan:
    name: str
