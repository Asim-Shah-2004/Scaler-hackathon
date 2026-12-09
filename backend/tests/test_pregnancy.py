from datetime import date

from app.domain import pregnancy


def test_week_from_due_date():
    assert pregnancy.week_of("2027-03-01", date(2026, 12, 10)) == 29
    assert pregnancy.week_of(None, date(2026, 12, 10)) is None
    assert pregnancy.week_of("bad", date(2026, 12, 10)) is None


def test_stage_never_ahead_of_week():
    for week in range(1, 43):
        assert pregnancy.stage(week)["week"] <= max(week, 4)
