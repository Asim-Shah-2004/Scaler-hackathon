import asyncio
import base64
import hashlib
import hmac
import re
import secrets
import time
from urllib.parse import parse_qsl, quote, urlsplit
from uuid import NAMESPACE_URL, uuid5
from xml.sax.saxutils import escape

import httpx
from fastapi import APIRouter, HTTPException, Request, Response

from app.agent.turn import Turn, TurnInput
from app.api.deps import ContainerDep, UserDep
from app.api.security import PHONE
from app.config import Settings
from app.core import http
from app.core.clock import iso_now
from app.core.ratelimit import TokenBucket
from app.providers.errors import ProviderNotConfigured, ProviderUnavailable
from app.services import benefits, clinic_documents, home, users, vision, whatsapp_documents, whatsapp_out
from app.services.container import Container
from app.store import Doc
from app.voice.languages import resolve

router = APIRouter(prefix="/v1/whatsapp", tags=["whatsapp"])
COLLECTION = "whatsapp_links"
AUDIO = "whatsapp_audio"
EXPIRES_IN = 600
MAX_BODY = 32_000
LINK = re.compile(r"LINK ([0-9A-F]{16})", re.I)
LINK_LIMIT = TokenBucket(capacity=4, refill_per_second=0.07)
CHAT_LIMIT = TokenBucket(capacity=8, refill_per_second=0.12)


def _app_link(settings: Settings, destination: str) -> str:
    callback = urlsplit(settings.whatsapp_webhook_url)
    return f"{callback.scheme}://{callback.netloc}/app/?open={destination}"


def _message_sid(sid: str) -> bool:
    return bool(re.fullmatch(r"(?:SM|MM)[0-9a-fA-F]{32}", sid))


async def _attachment(url: str, auth: tuple[str, str] | None, *, allow_redirect: bool) -> bytearray:
    async with http.client().stream("GET", url, auth=auth, follow_redirects=False, timeout=5) as response:
        if response.is_redirect and allow_redirect:
            location = urlsplit(response.headers.get("location", ""))
            if location.scheme != "https" or location.netloc != "mms.twiliocdn.com":
                raise ValueError("Unexpected Twilio media host")
            return await _attachment(location.geturl(), None, allow_redirect=False)
        response.raise_for_status()
        data = bytearray()
        async for chunk in response.aiter_bytes():
            if len(data) + len(chunk) > 4_000_000:
                raise ValueError("Attachment exceeds size limit")
            data.extend(chunk)
        return data


async def _media(c: Container, user: Doc, form: dict[str, str], question: str) -> Response:
    sid, account = form.get("MessageSid", ""), form.get("AccountSid", "")
    if not _message_sid(sid) or not re.fullmatch(r"AC[0-9a-fA-F]{32}", account):
        return _twiml()
    if not CHAT_LIMIT.allow(user["id"]):
        return _twiml("Please wait a moment before sending another attachment.")
    url = form.get("MediaUrl0", "")
    resource = rf"https://api\.twilio\.com/2010-04-01/Accounts/{account}/Messages/{sid}/Media/ME[0-9a-fA-F]{{32}}"
    if not re.fullmatch(resource, url):
        return _twiml("I could not open this attachment. You can upload it securely in Sakhi.")
    mime = form.get("MediaContentType0", "").split(";", 1)[0]
    if mime not in {
        "image/jpeg",
        "image/png",
        "audio/ogg",
        "audio/mpeg",
        "audio/mp4",
        "audio/wav",
        "audio/opus",
        "audio/amr",
    }:
        return _twiml("Send one JPEG or PNG photo, or a voice note.")
    if not await c.store.create_if_missing("whatsapp_receipts", {"id": sid, "user_id": user["id"]}):
        return _twiml()
    if mime.startswith("audio/"):
        started = time.monotonic()
        try:
            async with asyncio.timeout(6):
                data = await _attachment(url, (account, c.settings.twilio_auth_token), allow_redirect=True)
                transcript = await c.stt.transcribe(bytes(data), mime, user.get("language") or "en-IN")
        except (TimeoutError, ValueError, httpx.HTTPError, ProviderUnavailable, ProviderNotConfigured):
            await c.store.delete("whatsapp_receipts", sid)
            return _twiml("I could not hear that voice note. Please send it again.")
        if not transcript.text.strip():
            return _twiml("I could not hear that voice note. Please try again.")
        budget = max(5.0, 13.5 - (time.monotonic() - started))
        return await _chat(c, user, sid, transcript.text, accepted=True, voice=True, budget=budget)
    try:
        async with asyncio.timeout(10):
            data = await _attachment(url, (account, c.settings.twilio_auth_token), allow_redirect=True)
            if (mime == "image/jpeg" and not data.startswith(b"\xff\xd8\xff")) or (
                mime == "image/png" and not data.startswith(b"\x89PNG\r\n\x1a\n")
            ):
                return _twiml("I could not read this image.")
            result = await vision.read_photo(
                c.groq,
                c.settings.vision_model,
                c.store,
                user,
                bytes(data),
                mime,
                resolve(user.get("language")),
                preview=True,
                question=question,
            )
            if len(data) <= 600_000 and result["text"]:
                key = f"{user['id']}:{uuid5(NAMESPACE_URL, sid)}"
                await c.store.put(
                    "care_note_sources",
                    {
                        "id": key,
                        "user_id": user["id"],
                        "mime": mime,
                        "data": base64.b64encode(data).decode(),
                    },
                )
                await c.store.put(
                    "care_notes",
                    {
                        "id": key,
                        "user_id": user["id"],
                        "kind": result["kind"]
                        if result["kind"]
                        in {
                            "report",
                            "prescription",
                            "bill",
                        }
                        else "report",
                        "text": result["text"],
                        "has_source": True,
                        "created_at": iso_now(),
                        "measurements": result.get("measurements", []),
                    },
                )
            return _twiml(
                result["text"].strip()[:1250] or "I could not read any text from this image. Try a clearer photo."
            )
    except (TimeoutError, ValueError, httpx.HTTPError, ProviderUnavailable, ProviderNotConfigured):
        await c.store.delete("whatsapp_receipts", sid)
        return _twiml("I could not finish this attachment. Please resend it or open Sakhi.")


async def _account_reply(c: Container, user: Doc, command: str) -> str:
    snapshot = await home.snapshot(c.store, user)
    visits, reminders = snapshot["appointments"], snapshot["reminders"]
    if command == "SUMMARY":
        return f"Upcoming visits: {len(visits)}\nReminders: {len(reminders)}"
    if user.get("discreet"):
        count = len(visits if command == "VISITS" else reminders)
        return f"{command.title()}: {count}. Details are hidden in discreet mode."
    if command == "VISITS":
        lines = [f"• {item['facility_name']} · {item['slot'].replace('T', ' ')}" for item in visits[:5]]
        return "Upcoming visits\n" + "\n".join(lines) if lines else "You have no upcoming visits."
    lines = [f"• {item['title']} · {', '.join(item.get('times') or [])}".rstrip(" ·") for item in reminders[:5]]
    return "Reminders\n" + "\n".join(lines) if lines else "You have no reminders."


async def _chat(
    c: Container, user: Doc, sid: str, text: str, *, accepted: bool = False, voice: bool = False, budget: float = 12
) -> Response:
    if not _message_sid(sid) or (not accepted and not CHAT_LIMIT.allow(user["id"])):
        return _twiml()
    if not accepted and not await c.store.create_if_missing("whatsapp_receipts", {"id": sid, "user_id": user["id"]}):
        return _twiml()
    answer: list[str] = []
    audio: dict[int, str | None] = {}
    try:
        async with asyncio.timeout(budget):
            turn = Turn(
                c,
                TurnInput(
                    user=user,
                    language=user.get("language") or "en-IN",
                    text=text[:1000],
                    speak=voice,
                    screen="chat",
                    external_chat=True,
                ),
            )
            async for event in turn.run():
                if event["type"] == "text":
                    answer.append(str(event["text"]))
                elif event["type"] == "audio":
                    audio[int(event["index"])] = event.get("data")
    except TimeoutError:
        pass
    message = " ".join(answer).strip()
    if not message:
        await c.store.delete("whatsapp_receipts", sid)
        return _twiml("I couldn't finish that reply. Send your question again here.")
    media = await _voice_reply(c, user, audio, len(answer)) if voice else None
    return _twiml(*parts(message), media=media)


async def _voice_reply(c: Container, user: Doc, audio: dict[int, str | None], count: int) -> str | None:
    clips = [audio.get(index) for index in range(count)]
    if not clips or not all(clips):
        return None
    token = secrets.token_urlsafe(24)
    expires = time.time() + 3600
    await asyncio.gather(
        *(
            c.store.put(AUDIO, {"id": f"{token}.{index}", "user_id": user["id"], "data": clip, "expires_at": expires})
            for index, clip in enumerate(clips)
        )
    )
    await c.store.put(AUDIO, {"id": token, "user_id": user["id"], "count": len(clips), "expires_at": expires})
    return c.settings.whatsapp_webhook_url.rsplit("/", 1)[0] + f"/audio/{token}.mp3"


def parts(message: str, limit: int = 1500) -> list[str]:
    chunks: list[str] = []
    current = ""
    for sentence in re.split(r"(?<=[.!?।])\s+", message):
        while len(sentence) > limit:
            cut = sentence.rfind(" ", 0, limit)
            cut = cut if cut > 0 else limit
            chunks.append(sentence[:cut].strip())
            sentence = sentence[cut:].strip()
        if current and len(current) + len(sentence) + 1 > limit:
            chunks.append(current)
            current = sentence
        else:
            current = f"{current} {sentence}".strip()
    if current:
        chunks.append(current)
    return chunks[:5]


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


def _twiml(*messages: str, media: str | None = None) -> Response:
    bodies = [message for message in messages if message]
    body = "".join(
        f"<Message><Body>{escape(text)}</Body>"
        + (f"<Media>{escape(media)}</Media>" if media and index == len(bodies) - 1 else "")
        + "</Message>"
        for index, text in enumerate(bodies)
    )
    return Response(f"<Response>{body}</Response>", media_type="application/xml")


@router.get("/audio/{token}.mp3")
async def voice_note(token: str, c: ContainerDep) -> Response:
    clip = await c.store.get(AUDIO, token) if re.fullmatch(r"[\w-]{32}", token) else None
    if not clip or clip["expires_at"] <= time.time():
        raise HTTPException(404)
    pieces = await asyncio.gather(*(c.store.get(AUDIO, f"{token}.{index}") for index in range(clip["count"])))
    return Response(b"".join(base64.b64decode(piece["data"]) for piece in pieces if piece), media_type="audio/mpeg")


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
    command = form.get("Body", "").strip()
    if command.upper() == "CLINIC READY" and await clinic_documents.ready(
        c.store, c.settings, phone, form.get("AccountSid", "")
    ):
        await clinic_documents.send_waiting(c.store, c.settings, phone)
        return _twiml("This clinic number is ready to receive approved Sakhi documents for the next 24 hours.")
    user = await c.store.get("users", users.user_id_for(phone))
    if not user:
        return _twiml(f"Sign in with this number to connect WhatsApp: {_app_link(c.settings, 'profile')}")
    link = await c.store.get(COLLECTION, user["id"])
    match = LINK.fullmatch(command)
    if match:
        if not link or link["status"] != "pending" or link["expires_at"] <= time.time():
            return _twiml()
        if not hmac.compare_digest(link["code_hash"], _hash(match[1])):
            return _twiml()
        connected = {
            "id": user["id"],
            "user_id": user["id"],
            "status": "connected",
            "created_at": link["created_at"],
            "account_sid": form.get("AccountSid", ""),
        }
        if await c.store.replace_if_current(COLLECTION, link, connected):
            return _twiml("WhatsApp is connected to Sakhi. Send HELP for the available commands.")
    elif link and link["status"] == "connected":
        await whatsapp_out.remember_account(c.store, user, form.get("AccountSid", ""))
        if form.get("NumMedia", "0") != "0":
            return await _media(c, user, form, command)
        if command.upper() == "STATUS":
            return _twiml("WhatsApp is connected to Sakhi.")
        if command.upper() in {"HELP", "TALK"}:
            return _twiml(
                "You can talk to Sakhi here. Send a message, voice note or photo. "
                "Send VISITS, REMINDERS, BENEFITS or SUMMARY for a quick update."
            )
        if command.upper() == "BENEFITS":
            return _twiml(
                *whatsapp_out.chunks(benefits.message(user) or "Tell me your state and whether you are pregnant first.")
            )
        if command.upper() in {"VISITS", "REMINDERS", "SUMMARY"}:
            return _twiml(await _account_reply(c, user, command.upper()))
        if command:
            return await _chat(c, user, form.get("MessageSid", ""), command)
    elif command.casefold() in {"hi", "hello", "hey", "help", "status", "talk"}:
        return _twiml(f"Open Sakhi, go to Profile and tap Link my account: {_app_link(c.settings, 'profile')}")
    return _twiml()


@router.post("/status")
async def delivery_status(request: Request, c: ContainerDep) -> Response:
    if not _configured(c.settings):
        raise HTTPException(503, "WhatsApp is not configured")
    callback = c.settings.whatsapp_webhook_url.rsplit("/", 1)[0] + "/status"
    await _signed_form(request, c.settings, callback)
    return Response(status_code=204)


FILE_TOKEN = re.compile(r"[a-zA-Z0-9_-]{32}")
PRIVATE_FILE = {"Cache-Control": "private, no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff"}


@router.api_route("/file/{token}/{filename}", methods=["GET", "HEAD"])
async def fetch_file(token: str, filename: str, request: Request, c: ContainerDep) -> Response:
    file = await c.store.get(whatsapp_out.FILES, token) if FILE_TOKEN.fullmatch(token) else None
    if not file or file["filename"] != filename or file["expires_at"] <= time.time():
        return Response(status_code=404, headers=PRIVATE_FILE)
    data = await whatsapp_documents.read_file(c.store, file)
    if data is None:
        return Response(status_code=404, headers=PRIVATE_FILE)
    return Response(
        data if request.method == "GET" else b"",
        media_type=file["mime"],
        headers={
            **PRIVATE_FILE,
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Content-Length": str(len(data)),
        },
    )


@router.post("/file-status/{token}")
async def file_status(token: str, request: Request, c: ContainerDep) -> Response:
    if not _configured(c.settings):
        raise HTTPException(503, "WhatsApp is not configured")
    callback = c.settings.whatsapp_webhook_url.rsplit("/", 1)[0] + f"/file-status/{token}"
    form = await _signed_form(request, c.settings, callback)
    status, sid = form.get("MessageStatus", ""), form.get("MessageSid", "")
    rank = whatsapp_out.DELIVERY
    if FILE_TOKEN.fullmatch(token) and status in rank and whatsapp_out.MESSAGE_ID.fullmatch(sid):
        for _ in range(3):
            file = await c.store.get(whatsapp_out.FILES, token)
            if not file or file.get("message_sid", sid) != sid or rank.get(file["status"], -1) >= rank[status]:
                break
            if await c.store.replace_if_current(
                whatsapp_out.FILES, file, {**file, "message_sid": sid, "status": status}
            ):
                break
    return Response(status_code=204)
