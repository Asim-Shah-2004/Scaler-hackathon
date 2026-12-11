import asyncio
import re
from typing import Any

import orjson

from app.agent import commands, prompt
from app.core.clock import now
from app.providers.groq import Groq
from app.services import home
from app.store import Doc, DocumentStore

COLLECTION = "doctor_notes"
FIELDS = ("chief_complaint", "history", "red_flags", "medications", "cycle", "reports", "questions", "her_words")

WRITE = """You are a clinical scribe in India. Turn this patient's own words and app records into a short note
for their doctor, in clear clinical English. Use only facts present below; never add diagnoses or numbers.
Leave out anything not stated: no "not specified", "none mentioned" or guessed patterns.
red_flags: warning signs a doctor would flag from her stated facts (for example pain or bleeding in pregnancy).
questions: only questions she asked about her body or symptoms (never about schemes, money or the app), else empty.
Return JSON only with these keys:
"chief_complaint": one line,
"history": up to 6 short lines (onset, duration, severity, pattern, what helped),
"red_flags": up to 4 lines, empty if none,
"medications": up to 6 lines,
"cycle": one line or null,
"reports": up to 4 lines from documents,
"questions": up to 4 questions she wants answered,
"her_words": one short quote of the patient in their original language.

Records:
{records}
"""


UNKNOWN = re.compile(
    r"not (?:specified|mentioned|reported|stated)|no details|none (?:mentioned|reported)|unknown", re.I
)


def _lines(value: Any, limit: int) -> list[str]:
    items = value if isinstance(value, list) else [value] if value else []
    kept = [str(item).strip()[:160] for item in items if str(item).strip()]
    return [line for line in kept if not UNKNOWN.search(line)][:limit]


def _parse(raw: str) -> Doc:
    match = re.search(r"\{.*\}", raw, re.S)
    try:
        data = orjson.loads(match.group(0)) if match else {}
    except orjson.JSONDecodeError:
        data = {}
    return {
        "chief_complaint": str(data.get("chief_complaint") or "").strip()[:200],
        "history": _lines(data.get("history"), 6),
        "red_flags": _lines(data.get("red_flags"), 4),
        "medications": _lines(data.get("medications"), 6),
        "cycle": str(data["cycle"]).strip()[:200] if data.get("cycle") else None,
        "reports": _lines(data.get("reports"), 4),
        "questions": _lines(data.get("questions"), 4),
        "her_words": str(data.get("her_words") or "").strip()[:240],
    }


async def _records(store: DocumentStore, user: Doc) -> Doc:
    uid = user["id"]
    snapshot, cards, notes, marks, messages = await asyncio.gather(
        home.snapshot(store, user),
        store.find("cards", user_id=uid, limit=40),
        store.find("care_notes", user_id=uid, limit=6),
        store.find("body_marks", user_id=uid, limit=10),
        store.find("messages", user_id=uid, limit=80),
    )
    said = [
        m["text"][:300]
        for m in sorted(messages, key=lambda m: m.get("ts", 0))
        if m.get("role") == "user" and not commands.detect(m["text"]) and not commands.SEND_WHATSAPP.search(m["text"])
    ]
    return {
        "profile": {k: user.get(k) for k in ("age", "city", "pregnant", "due_date")},
        "saved_cards": [{"type": c["type"], "lines": c.get("lines")} for c in cards if c.get("status") == "confirmed"],
        "medicine_reminders": [{"title": r["title"], "times": r.get("times")} for r in snapshot["reminders"]],
        "periods": [{k: p.get(k) for k in ("start_date", "end_date", "flow", "pain")} for p in snapshot["periods"][:6]],
        "cycle_summary": snapshot["cycle"],
        "body_map": [{k: m.get(k) for k in ("region", "note", "severity")} for m in marks],
        "documents": [n.get("text", "")[:500] for n in notes],
        "her_messages": said[-30:],
    }


def render(note: Doc, user: Doc) -> str:
    who = ", ".join(
        part
        for part in (
            str(user.get("name") or ""),
            f"{user['age']} years" if user.get("age") else "",
            "pregnant" if user.get("pregnant") else "",
            str(user.get("city") or ""),
        )
        if part
    )
    blocks = [f"Patient note for the doctor\n{who}".strip(), f"Main problem: {note['chief_complaint']}"]
    for title, key in (
        ("History", "history"),
        ("Warning signs", "red_flags"),
        ("Medicines", "medications"),
        ("Reports", "reports"),
        ("Patient's questions", "questions"),
    ):
        if note[key]:
            blocks.append(title + "\n" + "\n".join(f"- {line}" for line in note[key]))
    if note["cycle"]:
        blocks.append(f"Cycle: {note['cycle']}")
    if note["her_words"]:
        blocks.append(f'In the patient\'s words: "{note["her_words"]}"')
    blocks.append("Prepared from the patient's voice conversations with Sakhi, CARE RELAY.")
    return "\n\n".join(blocks)


async def build(groq: Groq, model: str, store: DocumentStore, user: Doc) -> Doc:
    records = await _records(store, user)
    payload = {
        "model": model,
        "messages": [{"role": "user", "content": WRITE.format(records=orjson.dumps(records).decode())}],
        "temperature": 0.1,
        "max_completion_tokens": 900,
        **prompt.model_options(model),
    }
    note = {
        "id": user["id"],
        "user_id": user["id"],
        **_parse(await groq.complete(payload)),
        "created_at": now().isoformat(),
    }
    note["text"] = render(note, user)
    await store.put(COLLECTION, note)
    return note


async def latest(store: DocumentStore, user: Doc) -> Doc | None:
    return await store.get(COLLECTION, user["id"])
