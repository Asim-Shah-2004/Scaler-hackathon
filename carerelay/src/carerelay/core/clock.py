import time
from datetime import UTC, datetime
from typing import Protocol


class Clock(Protocol):
    def now(self) -> datetime: ...

    def monotonic_ms(self) -> float: ...


class SystemClock:
    def now(self) -> datetime:
        return datetime.now(UTC)

    def monotonic_ms(self) -> float:
        return time.monotonic() * 1000.0


class FakeClock:
    def __init__(self, initial: datetime | None = None, mono_ms: float = 0.0) -> None:
        self._now = initial or datetime(2026, 1, 1, 9, 0, 0, tzinfo=UTC)
        self._mono_ms = mono_ms

    def now(self) -> datetime:
        return self._now

    def monotonic_ms(self) -> float:
        return self._mono_ms

    def advance(self, seconds: float) -> None:
        from datetime import timedelta

        self._now = self._now + timedelta(seconds=seconds)
        self._mono_ms += seconds * 1000.0
