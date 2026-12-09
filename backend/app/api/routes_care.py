from datetime import date
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.api.deps import ContainerDep, UserDep
from app.core.ratelimit import TokenBucket
from app.domain import pregnancy
from app.providers.errors import ProviderNotConfigured, ProviderUnavailable
from app.services import benefits, doctor_note, whatsapp_out

router = APIRouter(prefix="/v1/me", tags=["care"])


@router.get("/pregnancy")
async def get_pregnancy(user: UserDep) -> dict:
    if user.get("gender") == "male":
        raise HTTPException(404, "not_available")
    return pregnancy.summary(user, date.today())


NOTE_LIMIT = TokenBucket(capacity=6, refill_per_second=0.05)
SEND_LIMIT = TokenBucket(capacity=6, refill_per_second=0.05)


class SendRequest(BaseModel):
    what: Literal["doctor_note", "benefits"]


@router.get("/doctor-note")
async def get_note(user: UserDep, c: ContainerDep) -> dict:
    return {"note": await doctor_note.latest(c.store, user)}


@router.post("/doctor-note")
async def make_note(user: UserDep, c: ContainerDep) -> dict:
    if not NOTE_LIMIT.allow(user["id"]):
        raise HTTPException(429, "Please wait a moment before writing another note.")
    try:
        return {"note": await doctor_note.build(c.groq, c.settings.llm_model, c.store, user)}
    except (ProviderUnavailable, ProviderNotConfigured) as error:
        raise HTTPException(503, "The note could not be written right now.") from error


@router.get("/benefits")
async def list_benefits(user: UserDep) -> dict:
    return benefits.for_user(user)


@router.post("/whatsapp/send")
async def send_whatsapp(body: SendRequest, user: UserDep, c: ContainerDep) -> dict:
    if not SEND_LIMIT.allow(user["id"]):
        raise HTTPException(429, "Please wait a moment before sending again.")
    text = await message_for(c, user, body.what)
    if not text:
        raise HTTPException(404, "Nothing to send yet.")
    try:
        sent = await whatsapp_out.send(c.store, c.settings, user, text)
    except whatsapp_out.NotLinked as error:
        raise HTTPException(409, "WhatsApp is not linked.") from error
    except httpx.HTTPError as error:
        raise HTTPException(502, "WhatsApp could not send it.") from error
    return {"sent": sent}


async def message_for(c, user, what: str) -> str | None:
    if what == "benefits":
        return benefits.message(user)
    note = await doctor_note.latest(c.store, user)
    return note["text"] if note else None
