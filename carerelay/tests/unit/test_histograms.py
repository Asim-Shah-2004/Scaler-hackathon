from carerelay.telemetry.histograms import HistogramRegistry


def test_histogram_records_values() -> None:
    registry = HistogramRegistry()
    registry.observe("turn", 12.5)
    assert registry.snapshot()["turn"]
