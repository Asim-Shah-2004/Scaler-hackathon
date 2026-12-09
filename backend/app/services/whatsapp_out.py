import re

import httpx

from app.config import Settings
from app.core import http
from app.store import Doc, DocumentStore

LINKS = "whatsapp_links"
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
