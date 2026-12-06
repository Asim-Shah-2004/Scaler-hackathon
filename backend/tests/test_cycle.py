from datetime import date

from app.domain import cycle


def test_regular_cycle_prediction():
    summary = cycle.summarize(["2026-08-01", "2026-08-29", "2026-09-26", "2026-10-24"], date(2026, 11, 1))
    assert summary["average_cycle_days"] == 28
    assert summary["next_start"] == "2026-11-21"
    assert summary["irregular"] is False


def test_irregular_cycle_flagged():
    summary = cycle.summarize(["2026-05-01", "2026-06-20", "2026-07-08", "2026-09-10"], date(2026, 9, 20))
    assert summary["irregular"] is True


def test_empty_history():
    assert cycle.summarize([], date(2026, 1, 1)) == {"logged": 0, "status": "empty"}


def test_overdue_period_stays_visible_without_a_new_log():
    result = cycle.summarize(["2026-08-01", "2026-08-29", "2026-09-26"], date(2026, 12, 1))
    assert result["last_start"] == "2026-09-26"
    assert result["next_start"] == "2026-10-24"
    assert result["days_until_next"] == -38
