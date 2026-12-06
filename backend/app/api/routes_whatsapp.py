import asyncio
import base64
import hashlib
import hmac
import re
import secrets
import time
from urllib.parse import parse_qsl, quote, urlsplit
from xml.sax.saxutils import escape

from fastapi import APIRouter, HTTPException, Request, Response

from app.agent.turn import Turn, TurnInput
from app.api.deps import ContainerDep, UserDep
from app.api.security import PHONE
from app.config import Settings
from app.core.clock import iso_now
from app.core.ratelimit import TokenBucket
from app.services import users
from app.services.container import Container
from app.store import Doc

router = APIRouter(prefix="/v1/whatsapp", tags=["whatsapp"])
COLLECTION = "whatsapp_links"
EXPIRES_IN = 600
MAX_BODY = 32_000
LINK = re.compile(r"LINK ([0-9A-F]{16})", re.I)
LINK_LIMIT = TokenBucket(capacity=4, refill_per_second=0.07)
APP_DESTINATIONS = {"VISITS": "visits", "REMINDERS": "reminders", "SUMMARY": "summary"}
CHAT_LIMIT = TokenBucket(capacity=8, refill_per_second=0.12)
UI_DESTINATIONS = {
    "open_care_summary": "summary",
    "open_document_review": "documents",
    "open_research": "research",
    "find_providers": "providers",
    "show_body_map": "body",
}


def _app_link(settings: Settings, destination: str) -> str:
    callback = urlsplit(settings.whatsapp_webhook_url)
    return f"{callback.scheme}://{callback.netloc}/app/?open={destination}"


async def _chat(c: Container, user: Doc, sid: str, text: str) -> Response:
    if not re.fullmatch(r"(?:SM|MM)[0-9a-fA-F]{32}", sid) or not CHAT_LIMIT.allow(user["id"]):
        return _twiml()
    if not await c.store.create_if_missing("whatsapp_receipts", {"id": sid, "user_id": user["id"]}):
        return _twiml()
    answer, destination = [], "chat"
    try:
        async with asyncio.timeout(7):
            turn = Turn(
                c,
                TurnInput(
                    user=user,
                    language=user.get("language") or "en-IN",
                    text=text[:1000],
                    speak=False,
                    screen="chat",
                    external_chat=True,
                ),
            )
            async for event in turn.run():
                if event["type"] == "text":
                    answer.append(str(event["text"]))
                elif event["type"] == "ui" and isinstance(action := event.get("action"), dict):
                    target = UI_DESTINATIONS.get(action.get("type", ""))
                    if action.get("type") == "navigate" and action.get("screen") in ("visits", "reminders", "profile"):
                        target = action["screen"]
                    if target:
                        destination = target
    except TimeoutError:
        pass
    message = " ".join(answer).strip()[:1250]
    link = _app_link(c.settings, destination)
    return _twiml(f"{message}\n\n{link}" if message else f"Open Sakhi to continue: {link}")


def _configured(settings: Settings) -> bool:
    callback = urlsplit(settings.whatsapp_webhook_url)
    return bool(
        settings.twilio_auth_token
        and PHONE.fullmatch(settings.whatsapp_number)
        and callback.scheme == "https"
        and callback.hostname
        and not callback.username
        and not callback.fragment
        and callback.path == "/v1/whatsapp/inbound"
        and not callback.query
    )


def _hash(code: str) -> str:
    return hashlib.sha256(code.upper().encode()).hexdigest()


def _twiml(message: str = "") -> Response:
    body = f"<Message>{escape(message)}</Message>" if message else ""
    return Response(f"<Response>{body}</Response>", media_type="application/xml")


@router.get("")
async def status(user: UserDep, c: ContainerDep) -> dict:
    if not _configured(c.settings):
        return {"configured": False, "connected": False}
    link = await c.store.get(COLLECTION, user["id"])
    if link and link.get("status") == "pending" and link.get("expires_at", 0) > time.time():
        return {"configured": True, "connected": False, "pending": True}
    return {"configured": True, "connected": bool(link and link.get("status") == "connected")}


@router.post("/link")
async def start_link(user: UserDep, c: ContainerDep) -> dict:
    if not _configured(c.settings):
        raise HTTPException(503, "WhatsApp is not configured")
    if not LINK_LIMIT.allow(user["id"]):
        raise HTTPException(429, "Please wait before requesting another link")
    existing = await c.store.get(COLLECTION, user["id"])
    if existing and existing["status"] == "connected":
        raise HTTPException(409, "WhatsApp is already connected")
    code = secrets.token_hex(8).upper()
    pending = {
        "id": user["id"],
        "user_id": user["id"],
        "status": "pending",
        "code_hash": _hash(code),
        "expires_at": int(time.time()) + EXPIRES_IN,
        "created_at": iso_now(),
    }
    if existing:
        saved = await c.store.replace_if_current(COLLECTION, existing, pending)
    else:
        saved = await c.store.create_if_missing(COLLECTION, pending)
    if not saved:
        raise HTTPException(409, "WhatsApp link changed, try again")
    return {"url": f"https://wa.me/{c.settings.whatsapp_number[1:]}?text={quote(f'LINK {code}')}"}


@router.delete("/link")
async def disconnect(user: UserDep, c: ContainerDep) -> dict:
    await c.store.delete(COLLECTION, user["id"])
    return {"connected": False}


async def _signed_form(request: Request, settings: Settings, callback_url: str | None = None) -> dict[str, str]:
    if (
        request.url.query
        or request.headers.get("content-type", "").split(";")[0] != "application/x-www-form-urlencoded"
    ):
        raise HTTPException(415, "Invalid webhook encoding")
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > MAX_BODY:
            raise HTTPException(413, "Webhook is too large")
        raw.extend(chunk)
    try:
        pairs = parse_qsl(raw.decode(), keep_blank_values=True, max_num_fields=100, strict_parsing=True)
    except (UnicodeDecodeError, ValueError) as error:
        raise HTTPException(422, "Invalid webhook form") from error
    form = dict(pairs)
    if len(form) != len(pairs):
        raise HTTPException(422, "Duplicate webhook fields")
    signed = (callback_url or settings.whatsapp_webhook_url) + "".join(key + form[key] for key in sorted(form))
    expected = base64.b64encode(hmac.digest(settings.twilio_auth_token.encode(), signed.encode(), "sha1")).decode()
    supplied = request.headers.get("X-Twilio-Signature", "")
    if not hmac.compare_digest(expected.encode(), supplied.encode()):
        raise HTTPException(403, "Invalid webhook signature")
    return form


@router.post("/inbound")
async def inbound(request: Request, c: ContainerDep) -> Response:
    if not _configured(c.settings):
        raise HTTPException(503, "WhatsApp is not configured")
    form = await _signed_form(request, c.settings)
    sender = form.get("From", "")
    if not sender.startswith("whatsapp:") or form.get("To") != f"whatsapp:{c.settings.whatsapp_number}":
        return _twiml()
    phone = sender.removeprefix("whatsapp:")
    if not PHONE.fullmatch(phone):
        return _twiml()
    user = await c.store.get("users", users.user_id_for(phone))
    if not user:
        return _twiml()
    link = await c.store.get(COLLECTION, user["id"])
    command = form.get("Body", "").strip()
    match = LINK.fullmatch(command)
    if match:
        if not link or link["status"] != "pending" or link["expires_at"] <= time.time():
            return _twiml()
        if not hmac.compare_digest(link["code_hash"], _hash(match[1])):
            return _twiml()
        connected = {"id": user["id"], "user_id": user["id"], "status": "connected", "created_at": link["created_at"]}
        if await c.store.replace_if_current(COLLECTION, link, connected):
            return _twiml("WhatsApp is connected to Sakhi. Send HELP for the available commands.")
    elif link and link["status"] == "connected":
        if command.upper() in {"HELP", "STATUS"}:
            return _twiml("WhatsApp is connected. Send VISITS, REMINDERS or SUMMARY to open that view in Sakhi.")
        destination = APP_DESTINATIONS.get(command.upper())
        if destination:
            return _twiml(f"Open Sakhi: {_app_link(c.settings, destination)}")
        if command:
            return await _chat(c, user, form.get("MessageSid", ""), command)
    return _twiml()


@router.post("/status")
async def delivery_status(request: Request, c: ContainerDep) -> Response:
    if not _configured(c.settings):
        raise HTTPException(503, "WhatsApp is not configured")
    callback = c.settings.whatsapp_webhook_url.rsplit("/", 1)[0] + "/status"
    await _signed_form(request, c.settings, callback)
    return Response(status_code=204)
