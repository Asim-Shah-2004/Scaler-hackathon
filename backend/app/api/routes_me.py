import asyncio
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.api.deps import ContainerDep, UserDep
from app.core.clock import today
from app.domain import facilities
from app.services import cards, home, timeline, users
from app.voice.languages import LANGUAGES

router = APIRouter(prefix="/v1", tags=["me"])

PERSONAL = ("cards", "appointments", "reminders", "periods", "events", "messages", "referrals")


class ProfilePatch(BaseModel):
    name: str | None = Field(None, max_length=60)
    age: int | None = Field(None, ge=10, le=100)
    city: str | None = Field(None, max_length=60)
    lat: float | None = Field(None, ge=-90, le=90)
    lon: float | None = Field(None, ge=-180, le=180)
    language: str | None = None
    pregnant: bool | None = None
    due_date: str | None = None
    discreet: bool | None = None
    onboarded: bool | None = None
    topics: list[str] | None = Field(None, max_length=8)


class PeriodLog(BaseModel):
    start_date: str | None = None
    flow: Literal["light", "medium", "heavy"] | None = None
    pain: int | None = Field(None, ge=0, le=10)


@router.get("/me")
async def me(user: UserDep) -> dict[str, object]:
    return users.public(user)


@router.patch("/me")
async def update_me(body: ProfilePatch, user: UserDep, c: ContainerDep) -> dict[str, object]:
    if body.language and body.language not in LANGUAGES:
        raise HTTPException(422, "Unsupported language")
    return users.public(await users.update(c.store, user, body.model_dump(exclude_none=True)))


@router.delete("/me/data")
async def forget(user: UserDep, c: ContainerDep) -> dict[str, object]:
    removed = 0
    for collection in PERSONAL:
        docs = await c.store.find(collection, user_id=user["id"], limit=1000)
        await asyncio.gather(*(c.store.delete(collection, doc["id"]) for doc in docs))
        removed += len(docs)
    return {"removed": removed}


@router.get("/home")
async def home_view(user: UserDep, c: ContainerDep) -> dict[str, object]:
    return await home.snapshot(c.store, user)


@router.get("/history")
async def history(user: UserDep, c: ContainerDep) -> list[dict[str, object]]:
    messages = await c.store.find("messages", user_id=user["id"], limit=60)
    return sorted(messages, key=lambda m: m.get("ts", 0))


class SlotChange(BaseModel):
    slot: str = Field(min_length=10, max_length=25)


@router.post("/cards/{card_id}/slot")
async def change_slot(card_id: str, body: SlotChange, user: UserDep, c: ContainerDep) -> dict:
    try:
        return await cards.reschedule(c.store, user, card_id, body.slot)
    except cards.CardError as error:
        raise HTTPException(404, "Card or slot not found") from error


@router.post("/cards/{card_id}/{decision}")
async def decide(card_id: str, decision: Literal["confirm", "dismiss", "undo"], user: UserDep, c: ContainerDep) -> dict:
    try:
        if decision == "confirm":
            card, _ = await cards.confirm(c.store, user, card_id)
        elif decision == "undo":
            card = await cards.undo(c.store, user, card_id)
        else:
            card = await cards.dismiss(c.store, user, card_id)
    except cards.CardError as error:
        raise HTTPException(404, "Card not found") from error
    return card


@router.post("/reminders/{reminder_id}/taken")
async def reminder_taken(reminder_id: str, user: UserDep, c: ContainerDep) -> dict[str, str]:
    reminder = await c.store.get("reminders", reminder_id)
    if not reminder or reminder.get("user_id") != user["id"]:
        raise HTTPException(404, "Reminder not found")
    await c.store.put("reminders", {**reminder, "last_taken": today().isoformat()})
    await timeline.record(c.store, user["id"], "reminder", "Taken", reminder["title"])
    return {"status": "taken"}


@router.delete("/reminders/{reminder_id}")
async def stop_reminder(reminder_id: str, user: UserDep, c: ContainerDep) -> dict[str, str]:
    return await _set_status(c, user, "reminders", reminder_id, "stopped")


@router.delete("/appointments/{appointment_id}")
async def cancel_appointment(appointment_id: str, user: UserDep, c: ContainerDep) -> dict[str, str]:
    result = await _set_status(c, user, "appointments", appointment_id, "cancelled")
    await timeline.record(c.store, user["id"], "appointment", "Appointment cancelled")
    return result


@router.post("/periods")
async def log_period(body: PeriodLog, user: UserDep, c: ContainerDep) -> dict[str, object]:
    start = body.start_date or today().isoformat()
    await c.store.put(
        "periods",
        {
            "id": f"per_{user['id']}_{start}",
            "user_id": user["id"],
            "start_date": start,
            "flow": body.flow,
            "pain": body.pain,
        },
    )
    await timeline.record(c.store, user["id"], "period", "Period logged", start)
    return (await home.snapshot(c.store, user))["cycle"]


@router.get("/facilities")
async def nearby(user: UserDep, specialty: str | None = None) -> list[dict[str, object]]:
    return facilities.nearest(user.get("city"), user.get("lat"), user.get("lon"), specialty, limit=6)


async def _set_status(c: ContainerDep, user: UserDep, collection: str, doc_id: str, status: str) -> dict[str, str]:
    doc = await c.store.get(collection, doc_id)
    if not doc or doc.get("user_id") != user["id"]:
        raise HTTPException(404, "Not found")
    await c.store.put(collection, {**doc, "status": status})
    return {"id": doc_id, "status": status}
