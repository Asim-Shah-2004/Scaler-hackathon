from datetime import datetime


def escalate_owner(level: int) -> tuple[str, str]:
    ladder = (
        ("coordinator", "coordinator"),
        ("senior_coordinator", "senior_coordinator"),
        ("hospital_admin", "admin"),
    )
    return ladder[min(level, len(ladder) - 1)]


def escalation_deadline(now: datetime, level: int) -> datetime:
    from datetime import timedelta

    hours = (4, 8, 24)[min(level, 2)]
    return now + timedelta(hours=hours)
