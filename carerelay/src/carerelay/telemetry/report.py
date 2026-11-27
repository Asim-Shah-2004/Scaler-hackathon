import platform
from dataclasses import dataclass
from datetime import UTC, datetime

from carerelay.telemetry.histograms import HistogramRegistry


@dataclass(frozen=True, slots=True)
class TestConditions:
    machine: str
    concurrency: int
    iterations: int
    injected_latency_ms: float
    audio_profile: str


def default_conditions(
    concurrency: int = 1,
    iterations: int = 1,
    injected_latency_ms: float = 0.0,
    audio_profile: str = "clean_16k",
) -> TestConditions:
    return TestConditions(
        machine=f"{platform.system()}-{platform.machine()}",
        concurrency=concurrency,
        iterations=iterations,
        injected_latency_ms=injected_latency_ms,
        audio_profile=audio_profile,
    )


def build_perf_report(
    registry: HistogramRegistry,
    mode: str,
    conditions: TestConditions,
) -> dict[str, object]:
    return {
        "timestamp": datetime.now(UTC).isoformat(),
        "mode": mode,
        "conditions": {
            "machine": conditions.machine,
            "concurrency": conditions.concurrency,
            "iterations": conditions.iterations,
            "injected_latency_ms": conditions.injected_latency_ms,
            "audio_profile": conditions.audio_profile,
        },
        "stages": registry.snapshot(),
    }
