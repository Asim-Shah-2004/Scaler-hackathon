import contextlib
import re
import secrets
import time
from urllib.parse import urlsplit

import httpx

from app.api.security import PHONE
from app.config import Settings
from app.core import http
from app.store import Doc, DocumentStore

LINKS = "whatsapp_links"
FILES = "whatsapp_files"
MESSAGE_ID = re.compile(r"(?:SM|MM)[0-9a-fA-F]{32}")
DELIVERY = {
    "accepted": 0,
    "queued": 0,
    "sending": 1,
    "sent": 2,
    "failed": 3,
    "undelivered": 3,
    "delivered": 4,
    "read": 5,
}
ACCOUNT = re.compile(r"AC[0-9a-fA-F]{32}")


class NotLinked(Exception):
    pass


async def remember_account(store: DocumentStore, user: Doc, account: str) -> None:
    link = await store.get(LINKS, user["id"])
    if link and ACCOUNT.fullmatch(account) and link.get("account_sid") != account:
        await store.put(LINKS, {**link, "account_sid": account})


async def linked(store: DocumentStore, user: Doc) -> bool:
    link = await store.get(LINKS, user["id"])
    return bool(link and link.get("status") == "connected" and link.get("account_sid"))


def chunks(text: str, limit: int = 1500) -> list[str]:
    parts: list[str] = []
    current = ""
    for block in re.split(r"\n{2,}", text.strip()):
        while len(block) > limit:
            cut = block.rfind("\n", 0, limit)
            cut = cut if cut > 0 else block.rfind(" ", 0, limit)
            cut = cut if cut > 0 else limit
            parts.append(block[:cut].strip())
            block = block[cut:].strip()
        if current and len(current) + len(block) + 2 > limit:
            parts.append(current)
            current = block
        else:
            current = f"{current}\n\n{block}".strip()
    if current:
        parts.append(current)
    return parts[:6]


async def send(store: DocumentStore, settings: Settings, user: Doc, text: str, media_url: str | None = None) -> int:
    link = await store.get(LINKS, user["id"])
    phone = user.get("phone")
    if not (link and link.get("status") == "connected" and link.get("account_sid") and phone):
        raise NotLinked
    account = link["account_sid"]
    url = f"https://api.twilio.com/2010-04-01/Accounts/{account}/Messages.json"
    messages = chunks(text)
    for index, body in enumerate(messages):
        form = {"From": f"whatsapp:{settings.whatsapp_number}", "To": f"whatsapp:{phone}", "Body": body}
        if media_url and index == len(messages) - 1:
            form["MediaUrl"] = media_url
        response = await http.client().post(url, data=form, auth=httpx.BasicAuth(account, settings.twilio_auth_token))
        if response.status_code >= 300:
            raise httpx.HTTPStatusError("twilio send failed", request=response.request, response=response)
    return len(messages)


async def send_file(
    store: DocumentStore,
    settings: Settings,
    user: Doc,
    file: Doc,
    recipient: tuple[str, str] | None = None,
    *,
    accompanying_note: str | None = None,
) -> str:
    if recipient is None:
        link = await store.get(LINKS, user["id"])
        if not link or link.get("status") != "connected":
            raise NotLinked
        recipient = str(link.get("account_sid") or ""), str(user.get("phone") or "")
    account, phone = recipient
    callback = urlsplit(settings.whatsapp_webhook_url)
    if not (
        ACCOUNT.fullmatch(account)
        and PHONE.fullmatch(phone)
        and PHONE.fullmatch(settings.whatsapp_number)
        and settings.twilio_auth_token
        and callback.scheme == "https"
        and callback.hostname
        and callback.path == "/v1/whatsapp/inbound"
    ):
        raise NotLinked
    token = secrets.token_urlsafe(24)
    origin = f"{callback.scheme}://{callback.netloc}/v1/whatsapp"
    record = {
        **file,
        "id": token,
        "user_id": user["id"],
        "expires_at": time.time() + 900,
        "status": "submitting",
    }
    await store.put(FILES, record)
    endpoint = f"https://api.twilio.com/2010-04-01/Accounts/{account}/Messages.json"
    form = {
        "From": f"whatsapp:{settings.whatsapp_number}",
        "To": f"whatsapp:{phone}",
        "MediaUrl": f"{origin}/file/{token}/{file['filename']}",
        "StatusCallback": f"{origin}/file-status/{token}",
    }
    try:
        response = await http.client().post(
            endpoint, data=form, auth=httpx.BasicAuth(account, settings.twilio_auth_token), timeout=5
        )
        response.raise_for_status()
        body = response.json()
    except (httpx.HTTPError, ValueError):
        current = await store.get(FILES, token)
        if current and current["status"] == "submitting":
            await store.replace_if_current(FILES, current, {**current, "status": "submission_unverified"})
        raise
    sid = body.get("sid") if isinstance(body, dict) else None
    if not isinstance(sid, str) or not MESSAGE_ID.fullmatch(sid):
        raise ValueError("Twilio did not return a message receipt")
    current = await store.get(FILES, token)
    status = body.get("status")
    status = status if status in DELIVERY else "queued"
    if current and current["status"] == "submitting":
        await store.replace_if_current(FILES, current, {**current, "message_sid": sid, "status": status})
    elif current:
        status = current["status"]
    if accompanying_note and status not in {"failed", "undelivered"}:
        with contextlib.suppress(httpx.HTTPError):
            await http.client().post(
                endpoint,
                data={key: form[key] for key in ("From", "To")} | {"Body": accompanying_note},
                auth=httpx.BasicAuth(account, settings.twilio_auth_token),
                timeout=3,
            )
    return status
