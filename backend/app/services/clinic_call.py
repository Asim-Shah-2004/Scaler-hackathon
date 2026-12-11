import hashlib
import hmac
import logging
import re
from datetime import date, datetime, time, timedelta

import httpx

from app.config import Settings, get_settings
from app.core import http
from app.core.clock import IST, iso_now, now, today
from app.core.ids import new_id
from app.domain import body_regions, pregnancy
from app.domain.facilities import SPECIALTIES
from app.services.tasks import patient_view
from app.store import Doc, DocumentStore
from app.voice.languages import resolve

BOOKING_TOOLS = {"confirm_booking", "decline_booking", "request_callback"}
logger = logging.getLogger(__name__)
_CLINIC_YES = re.compile(r"\byes\b|\bconfirmed\b|\breserved\b|\bbooked\b|हाँ|हां|ठीक है", re.I)
_CLINIC_NO = re.compile(r"\b(?:no|not|unavailable|cannot|can't)\b|नहीं|नही", re.I)


def doctors(settings: Settings) -> dict[str, str]:
    default = settings.demo_clinic_phone.strip()
    if not re.fullmatch(r"\+91[6-9]\d{9}", default):
        return {}
    configured = [default, *settings.demo_clinic_alternates.split(",")]
    return {
        f"doc_{hmac.new(settings.vapi_server_secret.encode(), phone.encode(), hashlib.sha256).hexdigest()[:16]}": phone
        for raw in configured
        if re.fullmatch(r"\+91[6-9]\d{9}", phone := raw.strip())
    }


def chosen_doctor(preference: Doc, options: dict[str, str]) -> str | None:
    chosen = preference.get("doctor_id")
    return chosen if isinstance(chosen, str) and chosen in options else next(iter(options), None)


def doctor_preferences(preference: Doc, options: dict[str, str]) -> Doc:
    fallback = next(iter(options), None)
    return {
        "selected_id": chosen_doctor(preference, options),
        "doctors": [
            {"id": ident, "phone_ending": phone[-4:], "is_default": ident == fallback}
            for ident, phone in options.items()
        ],
    }


def available(user: Doc, settings: Settings | None = None) -> bool:
    s = settings or get_settings()
    options = doctors(s)
    return bool(
        s.vapi_enabled
        and s.vapi_api_key
        and s.vapi_outbound_number_id
        and s.vapi_booking_assistant_id
        and len(s.vapi_server_secret) >= 32
        and options
        and s.demo_login
        and user.get("role") == "patient"
        and (user.get("phone") in s.demo_numbers or user.get("phone") in options.values())
    )


def variables(user: Doc, visit: Doc, booking_id: str) -> Doc:
    first_name = str(user.get("name") or "").split(maxsplit=1)[0:1]
    name = re.sub(r"[^\w'’-]", "", first_name[0], flags=re.UNICODE)[:40] if first_name else ""
    age = user.get("age")
    week = pregnancy.week_of(user.get("due_date"), today()) if user.get("pregnant") else None
    symptom_words = body_regions.symptoms(str(visit.get("reason") or ""))
    safe_symptoms = sorted(
        symptom_words & {"headache", "pain", "fever", "nausea", "tired", "cough", "rash", "दर्द", "बुखार", "चक्कर"}
    )
    slot = datetime.fromisoformat(visit.get("preferred_slot") or visit["slot"])
    preferred = slot.strftime("%A, %d %B %Y at %H:%M India time")
    return {
        "patient_first_name": name if name and not any(ch.isdigit() for ch in name) else "",
        "age": str(age) if isinstance(age, int) and not isinstance(age, bool) and 0 < age < 130 else "",
        "pregnancy_week": str(week) if week is not None else "",
        "concern": ", ".join(safe_symptoms) or "Consultation requested",
        "specialty": SPECIALTIES.get(visit.get("specialty"), "General physician"),
        "visit_mode": "in person",
        "preferred_window": preferred,
        "language": resolve(user.get("language")).name,
        "female_doctor": "yes" if visit.get("female_doctor") is True else "no preference specified",
        "booking_id": booking_id,
    }


async def queue(store: DocumentStore, user: Doc, visit: Doc, settings: Settings | None = None) -> bool:
    s = settings or get_settings()
    if not available(user, s) or visit.get("mode") != "in_person":
        return False
    status = visit.get("status")
    stale = False
    if status == "pending_clinic" and visit.get("clinic_started_at"):
        stale = datetime.fromisoformat(visit["clinic_started_at"]) < now() - timedelta(minutes=6)
    if status not in {"requested", "pending_clinic"} or (
        status == "pending_clinic" and visit.get("clinic_booking_id") and not stale
    ):
        return False
    booking_id = new_id("cbk")
    attempt = (visit.get("clinic_attempts") or 0) + 1
    if attempt > 3:
        return False
    preference = await store.get("clinic_preferences", user["id"])
    started = iso_now()
    updated = {
        **visit,
        "status": "pending_clinic",
        "clinic_status": "calling",
        "clinic_booking_id": booking_id,
        "clinic_started_at": started,
        "clinic_attempts": attempt,
    }
    if not await store.replace_if_current("appointments", visit, updated):
        return False
    booking = {
        "id": booking_id,
        "booking_id": booking_id,
        "visit_id": visit["id"],
        "user_id": user["id"],
        "status": "queued",
        "started_at": started,
        "doctor_id": chosen_doctor(preference or {}, doctors(s)),
    }
    await store.create_if_missing("clinic_calls", booking)
    return True


async def dispatch_pending(store: DocumentStore, user: Doc, settings: Settings) -> None:
    if not available(user, settings):
        return
    for record in await store.find("clinic_calls", user_id=user["id"], status="queued", limit=3):
        visit = await store.get("appointments", record["visit_id"])
        if not visit or visit.get("status") != "pending_clinic" or visit.get("clinic_booking_id") != record["id"]:
            continue
        if await store.replace_if_current("clinic_calls", record, {**record, "status": "dispatching"}):
            claimed = await store.get("clinic_calls", record["id"])
            if claimed:
                await start(store, user, visit, claimed, settings)
            return
    for status in ("calling", "dispatching"):
        for record in await store.find("clinic_calls", user_id=user["id"], status=status, limit=3):
            await reconcile(store, record, settings)


async def reconcile(store: DocumentStore, record: Doc, settings: Settings) -> None:
    age = now() - datetime.fromisoformat(record["started_at"])
    if age > timedelta(minutes=5):
        await finish(store, record, "no_answer", "The calling service did not return a confirmed time.")
        return
    call_id = record.get("vapi_call_id")
    checked_at = datetime.fromisoformat(record.get("checked_at") or record["started_at"])
    if (
        not isinstance(call_id, str)
        or not re.fullmatch(r"[\w-]{1,100}", call_id)
        or now() - checked_at < timedelta(seconds=20)
    ):
        return
    if not await store.replace_if_current("clinic_calls", record, {**record, "checked_at": iso_now()}):
        return
    try:
        response = await http.client().get(
            f"https://api.vapi.ai/call/{call_id}",
            headers={"Authorization": f"Bearer {settings.vapi_api_key}"},
            timeout=4,
        )
        response.raise_for_status()
        state = response.json()
    except (httpx.HTTPError, ValueError):
        return
    if state.get("status") == "ended":
        await finish(store, record, "no_answer", "The clinic did not confirm during the call.")


async def start(store: DocumentStore, user: Doc, visit: Doc, booking: Doc, settings: Settings) -> None:
    options = doctors(settings)
    doctor_id = booking.get("doctor_id")
    if not doctor_id:
        preference = await store.get("clinic_preferences", user["id"])
        doctor_id = chosen_doctor(preference or {}, options)
    destination = options.get(doctor_id)
    if not destination:
        await finish(store, booking, "failed", "The selected doctor is unavailable. Choose a doctor and try again.")
        return
    try:
        current = await store.get("appointments", visit["id"])
        if (
            not current
            or current.get("status") != "pending_clinic"
            or current.get("clinic_booking_id") != booking["id"]
        ):
            return
        response = await http.client().post(
            "https://api.vapi.ai/call",
            headers={"Authorization": f"Bearer {settings.vapi_api_key}"},
            json={
                "assistantId": settings.vapi_booking_assistant_id,
                "phoneNumberId": settings.vapi_outbound_number_id,
                "customer": {"number": destination},
                "assistantOverrides": {"variableValues": variables(user, visit, booking["id"])},
                "metadata": {"booking_id": booking["id"]},
            },
            timeout=10,
        )
        response.raise_for_status()
        call_id = response.json()["id"]
        if not isinstance(call_id, str) or not call_id:
            raise ValueError("Missing call ID")
    except (httpx.ConnectError, httpx.ConnectTimeout) as error:
        logger.warning("Clinic call connection failed: %s", type(error).__name__)
        await finish(store, booking, "failed", "The clinic call could not connect to the calling service.")
        return
    except httpx.RequestError as error:
        logger.warning("Clinic call submission uncertain: %s", type(error).__name__)
        return
    except httpx.HTTPStatusError as error:
        logger.warning("Clinic call request rejected: HTTP %s", error.response.status_code)
        await finish(store, booking, "failed", "The clinic call could not start.")
        return
    except (KeyError, ValueError, TypeError) as error:
        logger.warning("Clinic call response failed validation: %s", type(error).__name__)
        await finish(store, booking, "failed", "The clinic call could not start.")
        return
    await store.replace_if_current("clinic_calls", booking, {**booking, "status": "calling", "vapi_call_id": call_id})


async def identify(store: DocumentStore, call: Doc, settings: Settings) -> Doc | None:
    metadata = call.get("metadata")
    ident = metadata.get("booking_id") if isinstance(metadata, dict) else None
    call_id = call.get("id")
    if (
        not settings.vapi_booking_assistant_id
        or call.get("assistantId") != settings.vapi_booking_assistant_id
        or call.get("type") != "outboundPhoneCall"
        or not isinstance(call_id, str)
        or not call_id
        or not isinstance(ident, str)
        or len(ident) > 100
    ):
        return None
    record = await store.get("clinic_calls", ident)
    if not record or record.get("vapi_call_id", call_id) != call_id:
        return None
    if "vapi_call_id" in record:
        return record
    if record.get("status") not in {"dispatching", "calling"}:
        return None
    linked = {**record, "status": "calling", "vapi_call_id": call_id}
    if await store.replace_if_current("clinic_calls", record, linked):
        return linked
    current = await store.get("clinic_calls", ident)
    return current if current and current.get("vapi_call_id") == call_id else None


def _slot(args: Doc) -> str:
    day = date.fromisoformat(str(args.get("date", "")))
    clock = str(args.get("time", ""))
    if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", clock):
        raise ValueError("Invalid time")
    dt = datetime.combine(day, time.fromisoformat(clock), tzinfo=IST)
    if dt <= now() or dt > now() + timedelta(days=365):
        raise ValueError("Invalid date")
    return dt.isoformat(timespec="minutes")


async def tool(store: DocumentStore, booking: Doc, name: str, args: Doc, utterance: str) -> str:
    if args.get("booking_id") != booking["id"]:
        return "The booking reference did not match. This change was not saved."
    if name == "confirm_booking":
        if not _CLINIC_YES.search(utterance) or _CLINIC_NO.search(utterance):
            return "Ask the clinic to explicitly confirm the exact date and time. Nothing was saved."
        try:
            confirmed_slot = _slot(args)
        except ValueError:
            return "Please confirm an exact future calendar date and time in India time before saving."
        if await finish(store, booking, "confirmed", "Clinic confirmed the visit.", confirmed_slot):
            visit = await store.get("appointments", booking["visit_id"])
            if visit and visit.get("status") == "confirmed":
                saved = datetime.fromisoformat(visit["slot"]).strftime("%A, %d %B %Y at %H:%M IST")
                return f"Thank you, the appointment is booked for {saved}."
        return "This confirmation could not be saved. Please do not say the appointment is booked."
    if name == "request_callback":
        reason = "The clinic asked for another call."
        extra = args.get("when")
    else:
        reason = "The clinic could not confirm a time."
        extra = args.get("next_available")
        if args.get("reason") == "voicemail":
            reason = "The call went to voicemail."
    if isinstance(extra, str) and re.fullmatch(r"[\w: /,.-]{1,65}", extra) and not re.search(r"\d{7,}", extra):
        reason += f" Suggested time: {extra}."
    await finish(store, booking, "declined", reason)
    return "Thank you. The clinic has not confirmed a booking."


async def finish(store: DocumentStore, booking: Doc, outcome: str, summary: str, slot: str | None = None) -> bool:
    visit = await store.get("appointments", booking["visit_id"])
    if not visit or visit.get("clinic_booking_id") != booking["id"]:
        return False
    existing = visit.get("clinic_status")
    if visit.get("status") == "cancelled":
        return False
    if existing == "calling":
        changed = {
            **visit,
            "status": "confirmed" if outcome == "confirmed" else "requested",
            "clinic_status": outcome,
            "clinic_summary": summary,
        }
        if slot:
            changed["slot"] = slot
        if not await store.replace_if_current("appointments", visit, changed):
            visit = await store.get("appointments", booking["visit_id"])
        else:
            visit = changed
    if not visit or visit.get("clinic_booking_id") != booking["id"] or visit.get("clinic_status") != outcome:
        return False
    if visit.get("status") == "cancelled":
        return False
    user_id = booking["user_id"]
    tag = booking["id"]
    if outcome == "confirmed":
        when = datetime.fromisoformat(visit["slot"])
        alert = when - timedelta(hours=2)
        await store.create_if_missing(
            "reminders",
            {
                "id": f"rem_{visit['id']}",
                "user_id": user_id,
                "kind": "appointment",
                "title": "Clinic visit",
                "status": "active",
                "on": alert.date().isoformat(),
                "times": [alert.strftime("%H:%M")],
            },
        )
        title, detail = "Clinic confirmed your visit", visit["slot"]
    else:
        profile = await store.get("users", user_id)
        await store.create_if_missing(
            "tasks",
            {
                "id": f"tsk_{tag}",
                "user_id": user_id,
                "kind": "appointment",
                "status": "open",
                "priority": "medium",
                "title": "Clinic could not confirm",
                "detail": visit["clinic_summary"],
                "clinic_status": outcome,
                "clinic_summary": visit["clinic_summary"],
                "patient": patient_view(profile or {}),
                "notes": [],
            },
        )
        title, detail = "Clinic could not confirm your visit", visit["clinic_summary"]
    await store.create_if_missing(
        "events",
        {
            "id": f"evt_{tag}",
            "user_id": user_id,
            "visit_id": visit["id"],
            "kind": f"clinic_{outcome}",
            "title": title,
            "detail": detail,
        },
    )
    latest = await store.get("clinic_calls", tag)
    if latest and latest.get("status") in {"dispatching", "calling"}:
        await store.replace_if_current(
            "clinic_calls",
            latest,
            {**latest, "status": outcome, "summary": visit["clinic_summary"], "ended_at": iso_now()},
        )
    return True
