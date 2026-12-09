from datetime import date, datetime, timedelta

from app.core.clock import iso_now, today
from app.core.ids import new_id
from app.domain import body_regions
from app.domain.facilities import SPECIALTIES
from app.services import clinic_call, tasks, timeline
from app.store import Doc, DocumentStore

SEVERITY_PRIORITY = {5: "high", 4: "high", 3: "medium"}


async def apply(store: DocumentStore, user: Doc, card: Doc) -> Doc:
    handler = HANDLERS.get(card["type"])
    result = await handler(store, user, card) if handler else {}
    return {**card, "status": "confirmed", "result": result}


async def _concern(store: DocumentStore, user: Doc, card: Doc) -> dict[str, object]:
    data = card["data"]
    priority = SEVERITY_PRIORITY.get(int(data.get("severity", 2)), "low")
    existing = await tasks.find_open(store, user["id"], "concern", data["summary"])
    if existing:
        return {"task_id": existing["id"], "merged": True}
    task = await tasks.open_task(store, user, "concern", data["summary"], _join(data.get("symptoms")), priority)
    region = body_regions.guess(f"{data['summary']} {_join(data.get('symptoms'))}") or data.get("region")
    if region:
        await store.put(
            "body_marks",
            {
                "id": f"{user['id']}:{card['id']}",
                "user_id": user["id"],
                "region": region,
                "note": data["summary"][:200],
                "severity": int(data.get("severity", 2)),
                "source": "voice",
                "created_at": iso_now(),
            },
        )
    await timeline.record(store, user["id"], "concern", "Concern shared with your care team", data["summary"])
    return {"task_id": task["id"]}


async def _appointment(store: DocumentStore, user: Doc, card: Doc) -> dict[str, object]:
    data = card["data"]
    facility = data.get("facility") or {}
    if not data.get("slot") or not facility:
        return {"error": "no_slot"}
    if data.get("mode", "in_person") == "in_person" and clinic_call.available(user):
        visit = {
            "id": f"apt_{card['id']}",
            "user_id": user["id"],
            "status": "pending_clinic",
            "clinic_status": "calling",
            "clinic_started_at": iso_now(),
            "slot": data["slot"],
            "preferred_slot": data["slot"],
            "facility_id": facility.get("id"),
            "facility_name": "Demo clinic",
            "specialty": data["specialty"],
            "mode": "in_person",
            "reason": data.get("reason"),
            "female_doctor": data.get("female_doctor"),
        }
        await store.create_if_missing("appointments", visit)
        stored = await store.get("appointments", visit["id"])
        if stored and not stored.get("clinic_booking_id"):
            await clinic_call.queue(store, user, stored)
        return {"appointment_id": visit["id"], "clinic_request": True, "reminder_id": f"rem_{visit['id']}"}
    booked = await store.find("appointments", user_id=user["id"], status="booked", limit=50)
    same = next((a for a in booked if a["slot"] == data["slot"] and a["facility_id"] == facility.get("id")), None)
    if same:
        return {"appointment_id": same["id"], "merged": True}
    appointment = await store.put(
        "appointments",
        {
            "id": new_id("apt"),
            "user_id": user["id"],
            "status": "booked",
            "slot": data["slot"],
            "facility_id": facility.get("id"),
            "facility_name": facility.get("name"),
            "facility_phone": facility.get("phone"),
            "specialty": data["specialty"],
            "mode": data.get("mode", "in_person"),
            "reason": data.get("reason"),
        },
    )
    when = datetime.fromisoformat(data["slot"])
    reminder = await _put_reminder(
        store,
        user,
        "appointment",
        f"{SPECIALTIES[data['specialty']]} at {facility.get('name')}",
        [(when - timedelta(hours=2)).strftime("%H:%M")],
        None,
        when.date().isoformat(),
    )
    await store.put("reminders", {**reminder, "specialty": data["specialty"], "facility": facility.get("name")})
    task = await tasks.open_task(
        store,
        user,
        "appointment",
        "Confirm booked appointment with facility",
        f"{facility.get('name')} · {data['slot']}",
        "low",
    )
    await timeline.record(
        store, user["id"], "appointment", "Appointment booked", f"{facility.get('name')} · {data['slot']}"
    )
    return {"appointment_id": appointment["id"], "reminder_id": reminder["id"], "task_id": task["id"]}


async def _reminder(store: DocumentStore, user: Doc, card: Doc) -> dict[str, object]:
    data = card["data"]
    reminder = await _put_reminder(store, user, data["kind"], data["title"], data["times"], data.get("days"), None)
    await timeline.record(store, user["id"], "reminder", "Reminder set", data["title"])
    return {"reminder_id": reminder["id"]}


async def _period(store: DocumentStore, user: Doc, card: Doc) -> dict[str, object]:
    data = card["data"]
    entry = await store.put(
        "periods",
        {
            "id": f"per_{user['id']}_{data['start_date']}",
            "user_id": user["id"],
            "start_date": data["start_date"],
            "end_date": data.get("end_date"),
            "flow": data.get("flow"),
            "pain": data.get("pain"),
            "notes": data.get("notes"),
        },
    )
    await timeline.record(store, user["id"], "period", "Period logged", data["start_date"])
    if (data.get("pain") or 0) >= 8 or data.get("flow") == "heavy":
        await tasks.open_task(
            store,
            user,
            "concern",
            "Severe period pain or heavy flow logged",
            f"Pain {data.get('pain')}/10, flow {data.get('flow')}",
            "medium",
        )
    return {"period_id": entry["id"]}


async def _barrier(store: DocumentStore, user: Doc, card: Doc) -> dict[str, object]:
    data = card["data"]
    task = await tasks.open_task(
        store, user, "barrier", f"Barrier: {data['barrier']}", data.get("note") or "", "medium"
    )
    await timeline.record(store, user["id"], "barrier", "Your coordinator will help with this", data["barrier"])
    return {"task_id": task["id"]}


async def _callback(store: DocumentStore, user: Doc, card: Doc) -> dict[str, object]:
    data = card["data"]
    detail = f"{data['reason']} · {data.get('preferred_time') or 'any time'}"
    task = await tasks.open_task(store, user, "callback", "Callback requested", detail, "high")
    await timeline.record(store, user["id"], "callback", "Callback requested", data.get("preferred_time") or "")
    return {"task_id": task["id"]}


async def _referral(store: DocumentStore, user: Doc, card: Doc) -> dict[str, object]:
    data = card["data"]
    facility = data.get("facility") or {}
    referral = await store.put(
        "referrals",
        {
            "id": new_id("ref"),
            "user_id": user["id"],
            "status": "sent",
            "facility_id": facility.get("id"),
            "facility_name": facility.get("name"),
            "specialty": data["specialty"],
            "reason": data.get("reason"),
            "consent": True,
        },
    )
    await tasks.open_task(
        store, user, "referral", f"Referral to {facility.get('name')}", data.get("reason") or "", "high"
    )
    await timeline.record(store, user["id"], "referral", "Referral sent with your consent", facility.get("name") or "")
    return {"referral_id": referral["id"]}


async def _put_reminder(
    store: DocumentStore, user: Doc, kind: str, title: str, times: list[str], days: int | None, on: str | None
) -> Doc:
    return await store.put(
        "reminders",
        {
            "id": new_id("rem"),
            "user_id": user["id"],
            "status": "active",
            "kind": kind,
            "title": title,
            "times": times,
            "days": days,
            "on": on,
        },
    )


async def move_appointment(store: DocumentStore, user: Doc, result: dict[str, object], slot: str) -> None:
    appointment = await store.get("appointments", str(result.get("appointment_id")))
    if appointment:
        await store.put("appointments", {**appointment, "slot": slot})
    reminder = await store.get("reminders", str(result.get("reminder_id")))
    if reminder:
        when = datetime.fromisoformat(slot)
        moved = {"times": [(when - timedelta(hours=2)).strftime("%H:%M")], "on": when.date().isoformat()}
        await store.put("reminders", {**reminder, **moved})
    await timeline.record(store, user["id"], "appointment", "Appointment moved", slot)


REVERSE = {"appointment_id": ("appointments", "cancelled"), "reminder_id": ("reminders", "stopped")}


async def undo(store: DocumentStore, user: Doc, card: Doc) -> Doc:
    result = card.get("result") or {}
    if not result.get("merged"):
        for key, (collection, status) in {**REVERSE, "referral_id": ("referrals", "cancelled")}.items():
            doc = await store.get(collection, result[key]) if result.get(key) else None
            if doc:
                await store.put(collection, {**doc, "status": status})
        task = await store.get("tasks", result["task_id"]) if result.get("task_id") else None
        if task:
            await store.put("tasks", {**task, "status": "done", "note": "Undone by patient"})
        if result.get("period_id"):
            await store.delete("periods", result["period_id"])
    await timeline.record(store, user["id"], card["type"], "Undone", card["title"])
    return {**card, "status": "undone"}


def _join(values: object) -> str:
    return ", ".join(values) if isinstance(values, list) else ""


HANDLERS = {
    "concern": _concern,
    "appointment": _appointment,
    "reminder": _reminder,
    "period": _period,
    "barrier": _barrier,
    "callback": _callback,
    "referral": _referral,
}


async def sample_periods(store: DocumentStore, user: Doc, count: int) -> int:
    taken = [date.fromisoformat(p["start_date"]) for p in await store.find("periods", user_id=user["id"], limit=50)]
    start = min([today(), *taken])
    for index in range(count):
        start -= timedelta(days=27 + index % 3 * 2)
        await store.put(
            "periods",
            {
                "id": f"per_{user['id']}_{start.isoformat()}",
                "user_id": user["id"],
                "start_date": start.isoformat(),
                "end_date": (start + timedelta(days=4 + index % 2)).isoformat(),
                "flow": ("medium", "heavy", "light")[index % 3],
                "pain": (4, 6, 3)[index % 3],
                "notes": "Sample entry",
            },
        )
    await timeline.record(store, user["id"], "period", "Sample periods added", f"{count} cycles")
    return count
