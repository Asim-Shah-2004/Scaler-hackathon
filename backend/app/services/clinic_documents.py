import asyncio
import re
import time

import httpx

from app.config import Settings
from app.services import clinic_call, doctor_note, whatsapp_documents, whatsapp_out
from app.store import Doc, DocumentStore

APPROVALS = "clinic_document_approvals"
INBOXES = "clinic_whatsapp_inboxes"
SHARES = "clinic_document_shares"
REQUEST = re.compile(
    r"\b(?:send|share|forward|whatsapp)\b.*\b(?:note|document|summary|pdf|whatsapp)\b"
    r"|\b(?:note|document|summary|pdf)\b.*\b(?:send|share|forward|whatsapp)\b"
    r"|(?:नोट|सारांश|दस्तावेज़).*भेज|भेज.*(?:नोट|सारांश|दस्तावेज़)",
    re.I,
)
NEGATIVE = re.compile(r"\b(?:don't|do not|never|no need)\b|मत भेज|नहीं भेज", re.I)


async def ready(store: DocumentStore, settings: Settings, phone: str, account: str) -> bool:
    doctor = next((key for key, value in clinic_call.doctors(settings).items() if value == phone), None)
    if not doctor or not whatsapp_out.ACCOUNT.fullmatch(account):
        return False
    await store.put(INBOXES, {"id": doctor, "account_sid": account, "expires_at": time.time() + 86_400})
    return True


async def send_waiting(store: DocumentStore, settings: Settings, phone: str) -> None:
    doctor = next((key for key, value in clinic_call.doctors(settings).items() if value == phone), None)
    if not doctor:
        return

    async def send_one(record: Doc) -> None:
        booking = await store.get("clinic_calls", record["id"])
        if booking and booking.get("doctor_id") == doctor and record.get("expires_at", 0) > time.time():
            await share(store, settings, booking, "waiting")

    records = await store.find(SHARES, status=f"waiting_{doctor}", limit=3)
    await asyncio.gather(*(send_one(record) for record in records))


async def share(store: DocumentStore, settings: Settings, booking: Doc, trigger: str) -> str:
    if (booking.get("closed_at") and trigger != "waiting") or booking["status"] not in {"calling", "confirmed"}:
        return "The call is no longer open for sharing."
    visit = await store.get("appointments", booking["visit_id"])
    if not visit or visit.get("clinic_booking_id") != booking["id"] or visit.get("status") == "cancelled":
        return "There is no current booking to share a note for."
    if trigger == "auto" and visit.get("clinic_status") != "confirmed":
        return ""
    doctor = booking.get("doctor_id")
    phone = clinic_call.doctors(settings).get(doctor)
    if not phone:
        return "The doctor on this call is unavailable for sharing." if trigger == "request" else ""
    uid = booking["user_id"]
    previous = await store.get(SHARES, booking["id"])
    waiting = previous and previous["status"] == f"waiting_{doctor}"
    if previous and not waiting:
        return (
            "The approved note was already submitted to WhatsApp."
            if previous["status"] == "submitted"
            else "The WhatsApp attachment could not be verified."
        )
    approval = await store.get(APPROVALS, uid)
    if (
        not approval
        or approval.get("status") != "approved"
        or approval.get("doctor_id") != doctor
        or approval.get("expires_at", 0) <= time.time()
        or (trigger == "auto" and approval.get("mode") != "auto")
        or (waiting and previous.get("approval_expiry") != approval.get("expires_at"))
    ):
        return "I need the patient's approval before I can share a document." if trigger == "request" else ""
    user = await store.get("users", uid)
    note = await doctor_note.latest(store, user) if user else None
    file = await whatsapp_documents.note_file(store, note, user) if user and note else None
    if not file or approval["version"] != file["version"] or approval.get("digest") != file["digest"]:
        return "The approved note is no longer available to share."
    inbox = await store.get(INBOXES, doctor)
    share_record = {"id": booking["id"], "user_id": uid, "status": "submitting"}
    if not inbox or inbox.get("expires_at", 0) <= time.time():
        if not previous:
            await store.create_if_missing(
                SHARES,
                {
                    **share_record,
                    "status": f"waiting_{doctor}",
                    "approval_expiry": approval["expires_at"],
                    "expires_at": approval["expires_at"],
                },
            )
        return "The approved note is waiting. Please message CLINIC READY to Sakhi on WhatsApp."
    claimed = (
        await store.replace_if_current(SHARES, previous, share_record)
        if waiting
        else await store.create_if_missing(SHARES, share_record)
    )
    if not claimed:
        return "The approved document already has a WhatsApp request."
    if not await store.replace_if_current(APPROVALS, approval, {**approval, "status": "used"}):
        await store.delete(SHARES, booking["id"])
        return "I need the patient's current approval before sharing."
    result = "failed"
    try:
        accepted = await whatsapp_out.send_file(
            store,
            settings,
            user,
            file,
            (inbox["account_sid"], phone),
            accompanying_note="Hello, this is Sakhi from Care Relay. Here is the approved note for the consultation.",
        )
        if accepted not in {"undelivered", "failed"}:
            result = "submitted"
    except (whatsapp_out.NotLinked, httpx.HTTPError, ValueError):
        pass
    await store.put(SHARES, {**share_record, "status": result})
    if result == "submitted":
        return "I submitted the approved doctor note to WhatsApp."
    return "WhatsApp could not verify the attachment. The appointment is separate from document delivery."
