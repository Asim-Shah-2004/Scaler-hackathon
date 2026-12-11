import asyncio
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
    visits = [
        *await store.find("appointments", user_id=uid, status="booked", limit=20),
        *await store.find("appointments", user_id=uid, status="confirmed", limit=20),
    ]
    for visit in visits:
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
    tracks_cycle = user.get("gender") != "male" and not user.get("pregnant")
    if tracks_cycle and (cycle.get("days_until_next") or 0) < -2:
        found.append({"kind": "period_late", "days": -cycle["days_until_next"]})
    order = ["visit_done", "visit_soon", "period_late", "medicine_day", "concern_followup"]
    return sorted(found, key=lambda fact: order.index(fact["kind"]))


async def recent_notes(store: DocumentStore, user: Doc) -> list[Doc]:
    uid = user["id"]
    saved, marks, notes = await asyncio.gather(
        store.find("cards", user_id=uid, status="confirmed", limit=8),
        store.find("body_marks", user_id=uid, limit=5),
        store.find("care_notes", user_id=uid, limit=5),
    )
    facts = [
        {"what": c["title"], "details": [line["v"] for line in c["lines"][:2]], "on": c.get("created_at", "")[:10]}
        for c in saved
    ]
    facts.extend(
        {"what": "confirmed body-map location", "details": [mark["region"]], "on": mark["created_at"][:10]}
        for mark in marks
    )
    facts.extend(
        {"what": f"confirmed {note['kind']}", "details": [note["text"][:420]], "on": note["created_at"][:10]}
        for note in notes
    )
    return facts


OPENER = """You are Sakhi, a warm women's health companion. Write ONE short spoken greeting in {language}
(under 22 words, {style}) for {name}. Pick the single most important item below and ask about it kindly,
like a friend who remembers. No lists, no emojis, no medical advice. Output only the greeting.
Items: {items}"""


async def remember_opener(store: DocumentStore, user: Doc, text: str) -> None:
    message = {"id": new_id("msg"), "user_id": user["id"], "role": "assistant", "text": text, "ts": time.time()}
    await store.put("messages", message)


SUMMARIES = "conversation_summaries"
SUMMARY = """Update a private running summary of a woman's earlier conversations with Sakhi, a women's health
assistant. Keep under 150 words, plain English, third person. Keep only what helps future care: health worries
and since when, what she tried, what she decided, family or money barriers, preferences, people she named.
Drop greetings and small talk. Never add facts that are not in the text. Output only the summary."""
_running: set[asyncio.Task[None]] = set()


async def summary(store: DocumentStore, user_id: str) -> str | None:
    found = await store.get(SUMMARIES, user_id)
    return found.get("text") if found else None


async def refresh_summary(store: DocumentStore, groq: object, model: str, user_id: str) -> None:
    rows = sorted(await store.find("messages", user_id=user_id, limit=60), key=lambda m: m.get("ts", 0))
    if len(rows) < 40:
        return
    found = await store.get(SUMMARIES, user_id) or {}
    if rows[-30].get("ts", 0) <= found.get("upto", 0):
        return
    older = rows[:-16]
    lines = "\n".join(f"{m['role']}: {m['text'][:300]}" for m in older)
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": SUMMARY},
            {"role": "user", "content": f"Current summary: {found.get('text') or 'none'}\n\nConversation:\n{lines}"},
        ],
        "temperature": 0.2,
        "max_completion_tokens": 400,
    }
    try:
        text = (await groq.complete(payload)).strip()
    except Exception:
        return
    if text:
        await store.put(SUMMARIES, {"id": user_id, "text": text[:1200], "upto": older[-1].get("ts", 0)})


def schedule_summary(store: DocumentStore, groq: object, model: str, user_id: str) -> None:
    task = asyncio.create_task(refresh_summary(store, groq, model, user_id))
    _running.add(task)
    task.add_done_callback(_running.discard)
