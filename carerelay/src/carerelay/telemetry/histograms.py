import math
from dataclasses import dataclass, field


@dataclass(slots=True)
class LatencyHistogram:
    samples: list[float] = field(default_factory=list)
    max_samples: int = 10_000

    def observe(self, value_ms: float) -> None:
        if len(self.samples) >= self.max_samples:
            self.samples.pop(0)
        self.samples.append(max(0.0, value_ms))

    def percentile(self, q: float) -> float:
        if not self.samples:
            return 0.0
        ordered = sorted(self.samples)
        idx = min(len(ordered) - 1, max(0, math.ceil(q * len(ordered)) - 1))
        return round(ordered[idx], 3)

    def summary(self) -> dict[str, float | int]:
        return {
            "count": len(self.samples),
            "p50": self.percentile(0.50),
            "p95": self.percentile(0.95),
            "p99": self.percentile(0.99),
        }


class HistogramRegistry:
    def __init__(self) -> None:
        self._histograms: dict[str, LatencyHistogram] = {}

    def observe(self, stage: str, value_ms: float) -> None:
        if stage not in self._histograms:
            self._histograms[stage] = LatencyHistogram()
        self._histograms[stage].observe(value_ms)

    def snapshot(self) -> dict[str, dict[str, float | int]]:
        return {k: v.summary() for k, v in sorted(self._histograms.items())}

    def render_prometheus(self, worker_lag_ms: float = 0.0) -> str:
        lines: list[str] = []
        for stage, hist in sorted(self._histograms.items()):
            s = hist.summary()
            lines.append(f'carerelay_stage_p95_ms{{stage="{stage}"}} {s["p95"]}')
            lines.append(f'carerelay_stage_count{{stage="{stage}"}} {s["count"]}')
        lines.append(f"carerelay_worker_lag_ms {worker_lag_ms}")
        return "\n".join(lines) + "\n"
