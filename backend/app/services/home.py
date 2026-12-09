import asyncio

from app.core.clock import iso_now, today
from app.domain import cycle
from app.services import users
from app.store import Doc, DocumentStore


async def snapshot(store: DocumentStore, user: Doc) -> Doc:
    uid = user["id"]
    cards, appointments, reminders, periods, events, user_tasks, referrals = await asyncio.gather(
        store.find("cards", user_id=uid, status="proposed", limit=6),
        store.find("appointments", user_id=uid, limit=50),
        store.find("reminders", user_id=uid, status="active", limit=30),
        store.find("periods", user_id=uid, limit=24),
        store.find("events", user_id=uid, limit=20),
        store.find("tasks", user_id=uid, limit=20),
        store.find("referrals", user_id=uid, limit=10),
    )
    upcoming = sorted(
        (
            a
            for a in appointments
            if a["status"] in {"pending_clinic", "requested"}
            or (a["status"] in {"booked", "confirmed"} and a["slot"] >= iso_now()[:16])
        ),
        key=lambda a: a["slot"],
    )[:20]
    return {
        "profile": users.public(user),
        "pending_cards": cards,
        "appointments": upcoming,
        "reminders": sorted(reminders, key=lambda r: min(r.get("times") or ["99:99"])),
        "cycle": cycle.summarize([p["start_date"] for p in periods], today()),
        "periods": sorted(periods, key=lambda p: p["start_date"], reverse=True),
        "timeline": events,
        "care": {
            "open_requests": sum(1 for t in user_tasks if t["status"] != "done"),
            "in_progress": sum(1 for t in user_tasks if t["status"] == "in_progress"),
            "coordinators": sorted(
                {t["assigned_name"] for t in user_tasks if t["status"] == "in_progress" and t.get("assigned_name")}
            ),
            "referrals": referrals,
        },
    }
