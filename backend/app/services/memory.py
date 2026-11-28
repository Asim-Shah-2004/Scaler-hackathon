import time
from datetime import datetime, timedelta

from app.core.clock import now
from app.core.ids import new_id
from app.store import Doc, DocumentStore


def _when(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        moment = datetime.fromisoformat(value)
    except ValueError:
        return None
    return moment if moment.tzinfo else moment.replace(tzinfo=now().tzinfo)


async def facts(store: DocumentStore, user: Doc, home: Doc) -> list[Doc]:
    uid, moment = user["id"], now()
    found: list[Doc] = []
    for visit in await store.find("appointments", user_id=uid, status="booked", limit=20):
        slot = _when(visit.get("slot"))
        if slot and moment - timedelta(days=3) <= slot < moment:
            found.append({"kind": "visit_done", "specialty": visit["specialty"], "where": visit.get("facility_name")})
        elif slot and moment <= slot < moment + timedelta(days=2):
            found.append({"kind": "visit_soon", "specialty": visit["specialty"], "when": visit["slot"]})
    for reminder in home.get("reminders", []):
        started = _when(reminder.get("created_at"))
        if reminder.get("kind") == "medicine" and started and reminder.get("last_taken") != moment.date().isoformat():
            day = (moment.date() - started.date()).days + 1
            if day >= 2:
                found.append({"kind": "medicine_day", "medicine": reminder["title"], "day": day})
    for task in await store.find("tasks", user_id=uid, limit=20):
        opened = _when(task.get("created_at"))
        if (
            task.get("kind") == "concern"
            and task.get("status") != "done"
            and opened
            and moment - opened >= timedelta(days=2)
        ):
            found.append({"kind": "concern_followup", "concern": task["title"], "days": (moment - opened).days})
    cycle = home.get("cycle") or {}
    if (cycle.get("days_until_next") or 0) < -2:
        found.append({"kind": "period_late", "days": -cycle["days_until_next"]})
    order = ["visit_done", "visit_soon", "period_late", "medicine_day", "concern_followup"]
    return sorted(found, key=lambda fact: order.index(fact["kind"]))


async def recent_notes(store: DocumentStore, user: Doc) -> list[Doc]:
    saved = await store.find("cards", user_id=user["id"], status="confirmed", limit=8)
    return [
        {"what": c["title"], "details": [line["v"] for line in c["lines"][:2]], "on": c.get("created_at", "")[:10]}
        for c in saved
    ]


OPENER = """You are Sakhi, a warm women's health companion. Write ONE short spoken greeting in {language}
(under 22 words, {style}) for {name}. Pick the single most important item below and ask about it kindly,
like a friend who remembers. No lists, no emojis, no medical advice. Output only the greeting.
Items: {items}"""


async def remember_opener(store: DocumentStore, user: Doc, text: str) -> None:
    message = {"id": new_id("msg"), "user_id": user["id"], "role": "assistant", "text": text, "ts": time.time()}
    await store.put("messages", message)
