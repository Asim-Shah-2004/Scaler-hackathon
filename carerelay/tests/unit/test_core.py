import logging

from carerelay.config import Settings
from carerelay.core.clock import FakeClock, SystemClock
from carerelay.core.errors import (
    CareRelayError,
    ConflictError,
    ConsentRequiredError,
    ForbiddenError,
    NotFoundError,
    UnauthorizedError,
    ValidationError,
)
from carerelay.core.ids import new_id, sha256_hex, short_hash
from carerelay.core.logging import configure_logging, get_logger, log_event
from carerelay.core.result import Err, Ok
from carerelay.telemetry.histograms import HistogramRegistry
from carerelay.telemetry.report import build_perf_report, default_conditions
from carerelay.telemetry.spans import FlightRecorder


def test_clock_and_ids() -> None:
    fake = FakeClock()
    t0 = fake.now()
    fake.advance(5.0)
    assert (fake.now() - t0).total_seconds() == 5.0
    assert fake.monotonic_ms() == 5000.0
    sys_clk = SystemClock()
    assert sys_clk.monotonic_ms() >= 0.0
    assert new_id("case").startswith("case_")
    assert len(sha256_hex("x")) == 64
    assert len(short_hash("x")) == 12


def test_errors_and_result() -> None:
    assert isinstance(Ok(1), Ok) and Ok(1).is_ok()
    assert isinstance(Err("x"), Err) and not Err("x").is_ok()
    errs = [
        CareRelayError("c", "m"),
        UnauthorizedError(),
        ForbiddenError(),
        NotFoundError(),
        ConflictError(),
        ValidationError(),
        ConsentRequiredError(),
    ]
    assert [e.status_code for e in errs] == [400, 401, 403, 404, 409, 422, 403]


def test_logging_and_config() -> None:
    configure_logging("INFO")
    logger = get_logger("test")
    log_event(logger, logging.INFO, "boot", case_id="c1", transcript="secret")
    cfg = Settings()
    assert len(cfg.master_key_bytes()) == 32


def test_telemetry_spans_histograms_and_report() -> None:
    clk = FakeClock()
    rec = FlightRecorder(clock=clk)
    with rec.span("stt", "call_1"):
        clk.advance(0.05)
    assert len(rec.traces["call_1"]) == 1
    assert rec.traces["call_1"][0].duration_ms == 50.0
    reg = HistogramRegistry()
    for v in (10.0, 20.0, 30.0, 40.0):
        reg.observe("stt", v)
    report = build_perf_report(reg, "local_simulation", default_conditions())
    assert report["mode"] == "local_simulation"
    assert "carerelay_stage_p95_ms" in reg.render_prometheus(12.5)
