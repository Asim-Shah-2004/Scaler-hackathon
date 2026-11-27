from datetime import date, timedelta
from statistics import mean, pstdev

DEFAULT_CYCLE = 28


def summarize(starts: list[str], today: date) -> dict[str, object]:
    days = sorted({date.fromisoformat(value) for value in starts if value})
    if not days:
        return {"logged": 0, "status": "empty"}
    gaps = [
        (later - earlier).days for earlier, later in zip(days, days[1:], strict=False) if (later - earlier).days > 10
    ]
    average = round(mean(gaps)) if gaps else DEFAULT_CYCLE
    spread = pstdev(gaps) if len(gaps) > 1 else 0.0
    last = days[-1]
    upcoming = last + timedelta(days=average)
    while upcoming < today - timedelta(days=average // 2):
        upcoming += timedelta(days=average)
    irregular = bool(gaps) and (spread > 7 or average < 21 or average > 35)
    return {
        "logged": len(days),
        "status": "irregular" if irregular else "regular",
        "average_cycle_days": average,
        "last_start": last.isoformat(),
        "next_start": upcoming.isoformat(),
        "days_until_next": (upcoming - today).days,
        "cycle_day": (today - last).days + 1 if today >= last else None,
        "fertile_window": [
            (upcoming - timedelta(days=16)).isoformat(),
            (upcoming - timedelta(days=12)).isoformat(),
        ],
        "irregular": irregular,
    }
