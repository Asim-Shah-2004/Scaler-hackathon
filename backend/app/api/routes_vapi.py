import asyncio
import base64
import hashlib
import hmac
import json
import re
import secrets
import time
from datetime import date
from typing import Annotated

import jwt
from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Header, HTTPException, Request, Response

from app.agent import actions, fastpath
from app.agent.turn import Turn, TurnInput
from app.api.deps import ContainerDep, UserDep
from app.core.clock import iso_now, today
from app.core.ratelimit import TokenBucket
from app.domain import safety
from app.services import benefits, cards, clinic_call, clinic_documents, home, memory
from app.services.container import Container
from app.store import Doc
from app.voice.languages import resolve

router = APIRouter(prefix="/v1/vapi", tags=["vapi"])
AUDIENCE = "sakhi-vapi-web"
STARTS = TokenBucket(capacity=2, refill_per_second=1 / 90)
WRITES = {
    "book_visit": "book_appointment",
    "set_reminder": "set_reminder",
    "log_period": "log_period",
    "request_callback": "request_callback",
    "log_concern": "log_concern",
    "record_barrier": "record_barrier",
    "refer_nearer": "refer_nearer",
}
RESTRICTED = {"gynaecology", "obstetrics", "fertility"}
AFFIRMATIVE = {"yes please", "yes save it", "yes confirm", "yes do it", "yes please save it"}
UNVERIFIED = "For account changes, sign in to Sakhi and start a call from the app."
HELP = "If you are in immediate danger in India, call 112 now. Do not wait for this call."


def _doc(value: object) -> Doc:
    return value if isinstance(value, dict) else {}


def _key(*parts: str) -> str:
    return hashlib.sha256("|".join(parts).encode()).hexdigest()


def _proposal_cipher(c: Container) -> Fernet:
    material = hmac.digest(c.settings.vapi_server_secret.encode(), b"sakhi-vapi-proposal-v1", "sha256")
    return Fernet(base64.urlsafe_b64encode(material))


@router.post("/grant")
async def grant(c: ContainerDep, user: UserDep) -> dict[str, str]:
    if not c.settings.vapi_ready:
        raise HTTPException(503, "Vapi key not set")
    if user["role"] != "patient":
        raise HTTPException(403, "Call Sakhi is available on patient profiles")
    if not STARTS.allow(user["id"]):
        raise HTTPException(429, "Please wait before starting another call")
    s = c.settings
    token_expiry = int(time.time()) + 420
    token = (
        jwt.encode(
            {"sub": user["id"], "aud": AUDIENCE, "jti": secrets.token_urlsafe(20), "exp": token_expiry},
            s.vapi_server_secret,
            algorithm="HS256",
        )
        if not s.vapi_guest_only
        else ""
    )
    vendor_token = s.vapi_public_key
    if s.vapi_can_sign:
        vendor_token = jwt.encode(
            {
                "orgId": s.vapi_org_id,
                "exp": int(time.time()) + 60,
                "token": {
                    "tag": "public",
                    "restrictions": {"allowedOrigins": s.vapi_origins, "allowedAssistantIds": [s.vapi_assistant_id]},
                },
            },
            s.vapi_api_key,
            algorithm="HS256",
        )
    return {"grant": token, "language": resolve(user.get("language")).name, "vapi_token": vendor_token}


async def _caller(c: Container, call: Doc) -> Doc | None:
    if c.settings.vapi_guest_only:
        return None
    if call.get("type") != "webCall" or not isinstance(call.get("id"), str):
        return None
    if call.get("assistantId") != c.settings.vapi_assistant_id:
        return None
    variables = _doc(_doc(call.get("assistantOverrides")).get("variableValues"))
    token = variables.get("grant")
    if not isinstance(token, str) or len(token) > 2048:
        return None
    try:
        claims = jwt.decode(
            token,
            c.settings.vapi_server_secret,
            algorithms=["HS256"],
            audience=AUDIENCE,
            options={"require": ["sub", "exp", "jti", "aud"]},
        )
    except jwt.InvalidTokenError:
        return None
    record = {"id": _key(claims["jti"]), "call": call["id"], "expires": claims["exp"]}
    if not await c.store.create_if_missing("vapi_grants", record):
        previous = await c.store.get("vapi_grants", record["id"])
        if not previous or previous.get("call") != call["id"]:
            return None
    user = await c.store.get("users", claims["sub"])
    return user if user and user.get("role") == "patient" else None


def _utterance(message: Doc) -> str:
    artifact = _doc(message.get("artifact"))
    messages = artifact.get("messages") or message.get("messages") or []
    if isinstance(messages, list):
        for item in reversed(messages):
            entry = _doc(item)
            if entry.get("role") != "user":
                continue
            value = entry.get("message") or entry.get("content")
            return value[:1000] if isinstance(value, str) else ""
    return ""


async def _answer(c: Container, user: Doc, text: str) -> str:
    reply: list[str] = []
    try:
        async with asyncio.timeout(6):
            async for event in Turn(
                c,
                TurnInput(
                    user=user,
                    language=user.get("language") or "en-IN",
                    text=text,
                    speak=False,
                    screen="chat",
                    external_chat=True,
                ),
            ).run():
                if event["type"] == "text":
                    reply.append(event["text"])
    except TimeoutError:
        pass
    return " ".join(reply).strip()[:900] or "Please ask that again."


def _normal_data(name: str, arguments: Doc) -> Doc:
    data = {k: v for k, v in arguments.items() if k not in {"type", "agreed"}}
    if name in {"log_concern", "book_visit", "refer_nearer"}:
        data.setdefault("specialty", "general")
    if name == "set_reminder":
        clock = data.pop("time", "")
        if not isinstance(clock, str) or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", clock):
            raise ValueError
        data["times"] = [clock]
    if name in {"book_visit", "log_period"}:
        field = "when" if name == "book_visit" else "start_date"
        day = date.fromisoformat(data.pop(field, ""))
        if (name == "log_period" and day > today()) or (name == "book_visit" and day < today()):
            raise ValueError
        data["preferred_date" if name == "book_visit" else "start_date"] = day.isoformat()
    return data


async def _tool(c: Container, user: Doc | None, call_id: str, name: str, args: Doc, utterance: str) -> str:
    if safety.detect(utterance) or name == "emergency":
        return HELP
    male = user and user.get("gender") == "male"
    if male and (name == "log_period" or args.get("specialty") in RESTRICTED):
        return "That service is unavailable for this profile."
    if name == "find_clinic":
        return "Open Find Clinics in Sakhi to look up current clinics and contact details for your area."
    if not user:
        return UNVERIFIED
    if name == "my_benefits":
        data = benefits.for_user(user)
        entries = data.get("eligible", [])
        names = [item["name"] for item in entries[:2] if "name" in item]
        return (
            f"You may qualify for {', '.join(names)}. Confirm eligibility with the scheme provider."
            if names
            else (benefits.message(user) or "Open Sakhi for scheme details.")
        )
    if name == "ask_sakhi":
        question = utterance or args.get("text", "")
        if not isinstance(question, str) or not question.strip():
            return "Please repeat the question."
        if safety.detect(question):
            return HELP
        return await _answer(c, user, question[:1000])
    proposal_id = _key(call_id, "proposal")
    if name == "confirm_change":
        spoken = fastpath.normalize(utterance).strip()
        if spoken not in fastpath.YES and spoken not in AFFIRMATIVE:
            return "Ask the caller to say yes after you read back the exact change."
        proposed = await c.store.get("vapi_proposals", proposal_id)
        if not proposed or proposed.get("status") != "pending" or proposed.get("user_id") != user["id"]:
            return "There is no change waiting to be confirmed."
        if proposed["expires"] < time.time():
            return "Read the proposed change again and ask for a new confirmation."
        try:
            details = json.loads(_proposal_cipher(c).decrypt(proposed["action"].encode(), ttl=90))
        except (InvalidToken, ValueError):
            return "That proposal has expired. Start again."
        if not await c.store.replace_if_current(
            "vapi_proposals",
            proposed,
            {
                "id": proposal_id,
                "user_id": user["id"],
                "status": "claimed",
            },
        ):
            return "That confirmation is already being processed."
        action = actions.parse({"actions": [{**details, "agreed": True}]})[0]
        card, _ = await cards.handle(c.store, user, action)
        if card.get("result", {}).get("error") or card.get("status") not in {"confirmed", "done"}:
            return "No confirmed change. Please check the app."
        if details["type"] == "book_appointment":
            return "A visit was added to Sakhi. The care team still needs to confirm it with the clinic."
        return "Saved to your Sakhi account."
    if name not in WRITES:
        return "That action is unavailable during calls."
    if not utterance or fastpath.normalize(utterance).strip() in (fastpath.YES | AFFIRMATIVE):
        return "Ask what the caller wants to change first."
    try:
        action = actions.parse({"actions": [{**_normal_data(name, args), "type": WRITES[name]}]})[0]
    except (IndexError, TypeError, ValueError):
        return "Please repeat the exact details so I can prepare the change."
    details = action.model_dump(exclude_none=True)
    await c.store.put(
        "vapi_proposals",
        {
            "id": proposal_id,
            "user_id": user["id"],
            "status": "pending",
            "action": _proposal_cipher(c).encrypt(json.dumps(details).encode()).decode(),
            "expires": int(time.time()) + 90,
        },
    )
    return "Read these details back and ask for a clear yes before calling confirm_change: " + json.dumps(
        details, ensure_ascii=False
    )


@router.post("/webhook", response_model=None)
async def webhook(request: Request, c: ContainerDep, x_vapi_secret: Annotated[str, Header()] = ""):
    expected = c.settings.vapi_server_secret
    if not expected or not hmac.compare_digest(x_vapi_secret.encode(), expected.encode()):
        raise HTTPException(401, "Invalid webhook signature")
    if not c.settings.vapi_enabled:
        raise HTTPException(503, "Vapi calling is disabled")
    try:
        envelope = _doc(await request.json())
    except ValueError as error:
        raise HTTPException(400, "Invalid webhook payload") from error
    message = _doc(envelope.get("message"))
    kind = message.get("type")
    if kind not in ("assistant-request", "tool-calls", "end-of-call-report"):
        return Response()
    call = _doc(message.get("call"))
    booking = await clinic_call.identify(c.store, call, c.settings)
    user = await _caller(c, call)
    if kind == "assistant-request":
        if not c.settings.vapi_assistant_id:
            raise HTTPException(503, "Vapi assistant not set")
        follow_up = ""
        if user:
            facts = await memory.facts(c.store, user, await home.snapshot(c.store, user))
            if any(item.get("kind") == "visit_done" for item in facts):
                follow_up = "Would you like to follow up on your last visit?"
        return {
            "assistantId": c.settings.vapi_assistant_id,
            "assistantOverrides": {
                "variableValues": {
                    "name": "there",
                    "language": resolve(user.get("language") if user else None).name,
                    "gender": user.get("gender", "undisclosed") if user else "undisclosed",
                    "private_word": "",
                    "memory": follow_up,
                }
            },
        }
    if kind == "end-of-call-report":
        if booking and booking["status"] == "calling":
            await clinic_call.finish(c.store, booking, "no_answer", "The clinic did not confirm during the call.")
        if booking:
            current = await c.store.get("clinic_calls", booking["id"])
            if current:
                await c.store.replace_if_current("clinic_calls", current, {**current, "closed_at": iso_now()})
        if user:
            await c.store.create_if_missing(
                "events",
                {
                    "id": _key(call["id"], "timeline"),
                    "user_id": user["id"],
                    "kind": "call",
                    "title": "Call with Sakhi",
                    "detail": "Sakhi voice call ended.",
                },
            )
        return Response()
    results = []
    utterance = _utterance(message)
    tool_list = message.get("toolCallList") or message.get("toolCalls") or []
    for item in tool_list[:8] if isinstance(tool_list, list) else []:
        tool = _doc(item)
        tool_id = tool.get("id")
        if not isinstance(tool_id, str) or len(tool_id) > 200:
            continue
        function = _doc(tool.get("function"))
        name = function.get("name") or tool.get("name")
        if not isinstance(name, str):
            continue
        args = function.get("arguments") if "arguments" in function else tool.get("parameters")
        if isinstance(args, str):
            try:
                args = json.loads(args)
            except ValueError:
                args = {}
        call_id = str(call.get("id", ""))[:150]
        if booking:
            current = await c.store.get("clinic_calls", booking["id"]) or booking
            if name == "share_approved_note":
                result = "Ask the clinic if they want the approved note on WhatsApp."
                if (
                    _doc(args).get("booking_id") == current["id"]
                    and clinic_documents.REQUEST.search(utterance)
                    and not clinic_documents.NEGATIVE.search(utterance)
                ):
                    result = await clinic_documents.share(c.store, c.settings, current, "request")
            elif name in clinic_call.BOOKING_TOOLS:
                result = await clinic_call.tool(c.store, current, name, _doc(args), utterance)
                if name == "confirm_booking" and result.startswith("Thank you, the appointment is booked"):
                    current = await c.store.get("clinic_calls", booking["id"]) or current
                    detail = await clinic_documents.share(c.store, c.settings, current, "auto")
                    if detail:
                        result += " " + detail
            else:
                result = "This tool is unavailable on clinic calls."
        else:
            result = await _tool(c, user, call_id, name, _doc(args), utterance)
        results.append({"toolCallId": tool_id, "result": result})
    return {"results": results}
