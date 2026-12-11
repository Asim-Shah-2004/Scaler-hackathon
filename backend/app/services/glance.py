from datetime import date
from typing import Literal

from app.core.clock import today
from app.domain.facilities import SPECIALTIES
from app.services import benefits, home
from app.store import Doc, DocumentStore

GlanceKind = Literal["reminders", "visits", "cycle", "care", "benefits", "today"]

SCREENS: dict[str, str] = {
    "reminders": "reminders",
    "visits": "visits",
    "cycle": "cycle",
    "care": "care",
    "benefits": "benefits",
}
STEPS: dict[str, list[tuple[str, str]]] = {
    "reminders": [
        ("Add a water reminder", "Remind me to drink water at ten, one and four"),
        ("Add an iron reminder", "Remind me to take iron every night at nine"),
    ],
    "visits": [
        ("Book a check-up", "Book me a general check-up"),
        ("Find a clinic", "Find a gynaecologist near me"),
    ],
    "cycle": [
        ("My period started today", "My period started today"),
        ("Is my cycle normal?", "Is my cycle normal?"),
    ],
    "care": [
        ("Ask for a call back", "Ask my care team to call me back"),
        ("Share a concern", "I want to tell my care team about a health concern"),
    ],
    "benefits": [
        ("How do I apply?", "How do I apply for these schemes?"),
        ("Send them to WhatsApp", "Send my schemes to my WhatsApp"),
    ],
    "today": [
        ("Show my reminders", "Show my reminders"),
        ("Show my visits", "Show my visits"),
    ],
}


def _due_today(reminder: Doc, day: date) -> bool:
    on = reminder.get("on")
    if on:
        return on == day.isoformat()
    days = reminder.get("days")
    return not days or day.strftime("%a").lower()[:3] in [d.lower()[:3] for d in days]


def _reminder(item: Doc, day: date) -> Doc:
    return {
        "title": item.get("title") or "Reminder",
        "kind": item.get("kind") or "custom",
        "times": item.get("times") or [],
        "taken": item.get("last_taken") == day.isoformat(),
        "today": _due_today(item, day),
    }


def _visit(item: Doc) -> Doc:
    return {
        "specialty": SPECIALTIES.get(item.get("specialty") or "", item.get("specialty") or "Visit"),
        "slot": item.get("slot"),
        "status": item.get("status"),
        "clinic": item.get("facility_name"),
        "reason": item.get("reason"),
    }


async def build(store: DocumentStore, user: Doc, kind: str) -> Doc:
    snap = await home.snapshot(store, user)
    day = today()
    reminders = [_reminder(r, day) for r in snap["reminders"]]
    visits = [_visit(a) for a in snap["appointments"]]
    data: Doc = {}
    if kind == "reminders":
        data = {"reminders": reminders}
    elif kind == "visits":
        data = {"visits": visits}
    elif kind == "cycle":
        data = {"cycle": snap["cycle"]}
    elif kind == "care":
        data = {"care": snap["care"], "pending": len(snap["pending_cards"])}
    elif kind == "benefits":
        found = benefits.for_user(user)
        data = {
            "total_inr": found["total_inr"],
            "schemes": [
                {"name": s["short"] or s["name"], "benefit": s["benefit"], "amount_inr": s["amount_inr"]}
                for s in found["eligible"][:4]
            ],
            "possible": len(found["possible"]),
        }
    elif kind == "today":
        data = {
            "reminders": [r for r in reminders if r["today"]],
            "visits": visits[:2],
            "cycle": snap["cycle"] if user.get("gender") != "male" else None,
            "care": snap["care"],
        }
    return {
        "kind": kind,
        "screen": SCREENS.get(kind),
        "date": day.isoformat(),
        "steps": [{"label": label, "say": say} for label, say in STEPS[kind]],
        **data,
    }
