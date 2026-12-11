import time
from datetime import date
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel

from app.api.deps import ContainerDep, UserDep
from app.core.ratelimit import TokenBucket
from app.domain import pregnancy
from app.providers.errors import ProviderNotConfigured, ProviderUnavailable
from app.services import (
    benefits,
    clinic_call,
    clinic_documents,
    doctor_note,
    plans,
    whatsapp_documents,
    whatsapp_out,
)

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
    try:
        if body.what == "doctor_note":
            note = await doctor_note.latest(c.store, user)
            if not note:
                raise HTTPException(404, "Save the doctor note before sending it.")
            file = await whatsapp_documents.note_file(c.store, note, user)
            if not file:
                raise HTTPException(409, "Prepare the doctor note PDF before sending it.")
            status = await whatsapp_out.send_file(
                c.store, c.settings, user, file, accompanying_note="Here is your Sakhi doctor note."
            )
            if status in {"failed", "undelivered"}:
                raise HTTPException(502, "WhatsApp could not accept the attachment.")
            return {"sent": 1, "status": status}
        text = benefits.message(user)
        if not text:
            raise HTTPException(404, "Nothing to send yet.")
        sent = await whatsapp_out.send(c.store, c.settings, user, text)
    except whatsapp_out.NotLinked as error:
        raise HTTPException(409, "WhatsApp is not linked.") from error
    except (httpx.HTTPError, ValueError) as error:
        raise HTTPException(502, "WhatsApp could not send it.") from error
    return {"sent": sent}


@router.get("/doctor-note/pdf")
async def get_note_pdf(user: UserDep, c: ContainerDep) -> Response:
    note = await doctor_note.latest(c.store, user)
    file = await whatsapp_documents.note_file(c.store, note, user) if note else None
    data = await whatsapp_documents.read_file(c.store, {**file, "user_id": user["id"]}) if file else None
    if data is None:
        raise HTTPException(404, "No doctor note PDF prepared yet.")
    return Response(
        data,
        media_type="application/pdf",
        headers={
            "Cache-Control": "private, no-store",
            "Content-Disposition": 'attachment; filename="sakhi-doctor-note.pdf"',
        },
    )


@router.put("/doctor-note/pdf")
async def save_note_pdf(
    user: UserDep,
    c: ContainerDep,
    pdf: Annotated[UploadFile, File()],
    note_created_at: Annotated[str, Form()],
    layout: Annotated[str, Form()],
) -> dict:
    if layout != whatsapp_documents.NOTE_LAYOUT:
        raise HTTPException(409, "Refresh the app before sharing the clinical summary.")
    note = await doctor_note.latest(c.store, user)
    if not note or note["created_at"] != note_created_at:
        raise HTTPException(409, "The doctor note changed. Refresh it before sharing.")
    data = await pdf.read(whatsapp_documents.PDF_MAX + 1)
    if len(data) > whatsapp_documents.PDF_MAX:
        raise HTTPException(413, "The doctor note PDF is too large.")
    if pdf.content_type != "application/pdf" or not data.startswith(b"%PDF-") or not data.rstrip().endswith(b"%%EOF"):
        raise HTTPException(415, "Expected the doctor note PDF.")
    await whatsapp_documents.save_note_pdf(c.store, note, user, data)
    return {"ready": True}


@router.put("/plans/{plan_id}/pdf")
async def save_plan_pdf(plan_id: str, user: UserDep, c: ContainerDep, pdf: Annotated[UploadFile, File()]) -> dict:
    data = await pdf.read(plans.PDF_MAX + 1)
    try:
        plan = await plans.attach_pdf(c.store, c.settings, user, plan_id, data)
    except LookupError as exc:
        raise HTTPException(404, "Plan not found") from exc
    except ValueError as exc:
        raise HTTPException(415, "Expected the plan PDF.") from exc
    return {"plan": plan}


class NoteApproval(BaseModel):
    doctor_id: str
    note_created_at: str
    mode: Literal["auto", "request"]


@router.get("/doctor-note/clinic-approval")
async def clinic_approval(user: UserDep, c: ContainerDep) -> dict:
    approval = await c.store.get(clinic_documents.APPROVALS, user["id"])
    if not approval or approval["status"] != "approved" or approval["expires_at"] <= time.time():
        return {"approval": None}
    note = await doctor_note.latest(c.store, user)
    if not note or whatsapp_documents.version(note, user) != approval["version"]:
        return {"approval": None}
    return {"approval": {key: approval[key] for key in ("doctor_id", "mode", "expires_at")}}


@router.put("/doctor-note/clinic-approval")
async def approve_note(body: NoteApproval, user: UserDep, c: ContainerDep) -> dict:
    if not clinic_call.available(user, c.settings):
        raise HTTPException(403, "Clinic calling is unavailable for this profile.")
    options = clinic_call.doctors(c.settings)
    preference = await c.store.get("clinic_preferences", user["id"])
    if body.doctor_id != clinic_call.chosen_doctor(preference or {}, options):
        raise HTTPException(409, "The selected doctor changed. Refresh before approving.")
    note = await doctor_note.latest(c.store, user)
    if not note or note["created_at"] != body.note_created_at:
        raise HTTPException(409, "The doctor note changed. Review it again before approving.")
    file = await whatsapp_documents.note_file(c.store, note, user)
    if not file:
        raise HTTPException(409, "Prepare the doctor note PDF before approving.")
    expires = time.time() + 3600
    await c.store.put(
        clinic_documents.APPROVALS,
        {
            "id": user["id"],
            "user_id": user["id"],
            "doctor_id": body.doctor_id,
            "mode": body.mode,
            "status": "approved",
            "version": file["version"],
            "digest": file["digest"],
            "expires_at": expires,
        },
    )
    return {"approval": {"doctor_id": body.doctor_id, "mode": body.mode, "expires_at": expires}}


@router.delete("/doctor-note/clinic-approval")
async def revoke_note(user: UserDep, c: ContainerDep) -> dict:
    await c.store.delete(clinic_documents.APPROVALS, user["id"])
    return {"approval": None}
