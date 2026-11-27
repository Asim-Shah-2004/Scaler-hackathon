from datetime import date, datetime, time, timedelta

from app.core.clock import IST, now
from app.core.ids import stable_hash

TIMES = [time(hour, minute) for hour in range(10, 17) for minute in (0, 30) if hour != 13]


def _taken(facility_id: str, day: date, at: time) -> bool:
    return int(stable_hash(f"{facility_id}{day}{at}", 4), 16) % 3 == 0


def available(facility_id: str, start: date | None = None, days: int = 7, limit: int = 6) -> list[str]:
    current = now()
    first = start or current.date()
    slots: list[str] = []
    for offset in range(days):
        day = first + timedelta(days=offset)
        if day.weekday() == 6:
            continue
        for at in TIMES:
            moment = datetime.combine(day, at, IST)
            if moment > current + timedelta(hours=2) and not _taken(facility_id, day, at):
                slots.append(moment.isoformat(timespec="minutes"))
            if len(slots) >= limit:
                return slots
    return slots


def closest(facility_id: str, preferred_date: str | None, preferred_time: str | None) -> str | None:
    start = _parse_date(preferred_date)
    options = available(facility_id, start=start, days=10, limit=40)
    if not options:
        return None
    if not preferred_time:
        return options[0]
    target = _minutes(preferred_time)
    first_day = options[0][:10]
    same_day = [slot for slot in options if slot[:10] == first_day]
    return min(same_day, key=lambda slot: abs(_minutes(slot[11:16]) - target))


def _parse_date(value: str | None) -> date | None:
    try:
        parsed = date.fromisoformat(value) if value else None
    except ValueError:
        return None
    return parsed if parsed and parsed >= now().date() else None


def _minutes(value: str) -> int:
    try:
        hour, minute = value.split(":")[:2]
        return int(hour) * 60 + int(minute)
    except ValueError:
        return 11 * 60
