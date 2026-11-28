import base64
import re
import time

import orjson

from app.agent import actions as act
from app.core.ids import new_id
from app.providers.groq import Groq
from app.services import cards
from app.store import Doc, DocumentStore
from app.voice.languages import Language

PROMPT = """This photo was shared by a woman in India using a health app. It may be a prescription, a lab report
or something else. Read it carefully and reply with only this JSON:
{{"kind":"prescription"|"report"|"other",
"summary":"2 short, simple sentences in {language} explaining what it says. Use her everyday words. Do not add
advice that is not written on it. For a report, say which values are marked high or low.",
"medicines":[{{"name":"medicine name as written","code":"dose code exactly as written, like 1-0-1, or null",
"how":"short instruction in {language}","times":["HH:MM"],"days":int|null}}],
"tests":["test name"]}}
Dose codes: 1-0-1 means 08:00 and 21:00, 1-1-1 means 08:00, 14:00 and 21:00, 0-0-1 means 21:00, 1-0-0 means
08:00, SOS means only when needed (times empty). "x 30 days" means days 30. If it is not a health document,
use kind "other" and say so kindly in the summary."""


SLOTS = ("08:00", "14:00", "21:00")


def _times(medicine: Doc) -> list[str]:
    code = re.fullmatch(r"\s*(\d)\s*-\s*(\d)\s*-\s*(\d)\s*", str(medicine.get("code") or ""))
    if code:
        return [slot for slot, dose in zip(SLOTS, code.groups(), strict=True) if dose != "0"]
    return [t for t in medicine.get("times") or [] if re.fullmatch(r"\d{2}:\d{2}", str(t))]


def _json(raw: str) -> Doc:
    match = re.search(r"\{.*\}", raw, re.DOTALL)
    try:
        return orjson.loads(match.group(0)) if match else {}
    except orjson.JSONDecodeError:
        return {}


async def read_photo(
    groq: Groq, model: str, store: DocumentStore, user: Doc, image: bytes, mime: str, language: Language
) -> Doc:
    url = f"data:{mime};base64,{base64.b64encode(image).decode()}"
    content = [
        {"type": "text", "text": PROMPT.format(language=language.name)},
        {"type": "image_url", "image_url": {"url": url}},
    ]
    payload = {"model": model, "messages": [{"role": "user", "content": content}], "temperature": 0.1}
    parsed = _json(await groq.complete({**payload, "max_completion_tokens": 900}))
    summary = str(parsed.get("summary") or "").strip()
    medicines = [m for m in parsed.get("medicines") or [] if isinstance(m, dict) and m.get("name")][:6]
    shown: list[Doc] = []
    if parsed.get("kind") in ("prescription", "report") and summary:
        points = [summary] + [f"{m['name']}: {m.get('how') or ''}".strip(": ") for m in medicines]
        points += [f"Test: {name}" for name in (parsed.get("tests") or [])[:3]]
        title = "Your prescription" if parsed.get("kind") == "prescription" else "Your report"
        info = act.ShowInfo(type="show_info", title=title, points=points[:6])
        card, _ = await cards.handle(store, user, info)
        shown.append(card)
        for medicine in medicines:
            times = _times(medicine)
            if not times:
                continue
            days = medicine.get("days") if isinstance(medicine.get("days"), int) else None
            reminder = act.SetReminder(
                type="set_reminder", kind="medicine", title=str(medicine["name"])[:120], times=times[:4], days=days
            )
            card, _ = await cards.handle(store, user, reminder)
            if not card.get("repeat"):
                shown.append(card)
    for role, text in (("user", "[shared a photo]"), ("assistant", summary)):
        if text:
            await store.put(
                "messages", {"id": new_id("msg"), "user_id": user["id"], "role": role, "text": text, "ts": time.time()}
            )
    return {"kind": parsed.get("kind") or "other", "text": summary, "cards": shown}
