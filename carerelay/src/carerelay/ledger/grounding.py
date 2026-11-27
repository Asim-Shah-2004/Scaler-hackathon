import re

_DIGIT_OR_TIME_RE = re.compile(r"\d|am|pm|baje", re.IGNORECASE)
_WEEKDAYS_RE = re.compile(
    r"\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|somwar|mangalwar|guruwar)\b",
    re.IGNORECASE,
)
_COMMITMENT_RE = re.compile(
    r"\b(booked|confirmed|accepted|completed|scheduled|prescribe|diagnose|guaranteed|fix ho)\b",
    re.IGNORECASE,
)
_ENTITY_RE = re.compile(
    r"\b(clinic|hospital|doctor|dr\.|sharma|verma|patel|mehta)\b",
    re.IGNORECASE,
)


def screen_courtesy_text(text: str, max_len: int = 80) -> tuple[bool, str]:
    clean = text.strip()
    if not clean:
        return True, ""
    if len(clean) > max_len:
        return False, "length_exceeded"
    if _DIGIT_OR_TIME_RE.search(clean):
        return False, "contains_digits_or_time"
    if _WEEKDAYS_RE.search(clean):
        return False, "contains_weekday"
    if _COMMITMENT_RE.search(clean):
        return False, "contains_commitment_verb"
    if _ENTITY_RE.search(clean):
        return False, "contains_named_entity"
    return True, "ok"
