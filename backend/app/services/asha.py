import re

import orjson

from app.agent import prompt
from app.core.ids import new_id
from app.providers.groq import Groq
from app.services import tasks, timeline
from app.store import Doc, DocumentStore
from app.voice.languages import Language

EXTRACT = """An ASHA community health worker in India describes a home visit to a woman. Return only this JSON:
{{"name":str|null,"village":str|null,"age":int|null,"pregnant":bool|null,"weeks":int|null,
"findings":[short English phrases],"risk":"high"|"medium"|"low",
"summary":"one short English line for the care coordinator",
"reply":"one or two short sentences in {language} for the ASHA: what you saved and the next step"}}
Risk is high for danger signs: bleeding, fits, severe headache or blurred vision in pregnancy, swollen face or
hands, high BP, baby not moving, high fever, severe anaemia, breathing trouble, thoughts of self-harm, violence.
Medium for pregnancy follow-up, anaemia, missed visits, irregular or painful periods. Otherwise low.
Write name and village in English letters. Never invent details that were not said.
Visit: {text}"""

PRIORITY = {"high": "critical", "medium": "medium", "low": "low"}


def _parse(raw: str) -> dict:
    match = re.search(r"\{.*\}", raw, re.DOTALL)
    try:
        data = orjson.loads(match.group(0)) if match else {}
    except orjson.JSONDecodeError:
        data = {}
    return data if isinstance(data, dict) else {}


async def _woman(store: DocumentStore, worker: Doc, name: str, village: str | None, facts: dict) -> Doc:
    previous = await store.find("asha_visits", user_id=worker["id"], limit=200)
    key = (name.strip().lower(), (village or "").strip().lower())
    known = next((v for v in previous if (v["name"].lower(), (v.get("village") or "").lower()) == key), None)
    existing = await store.get("users", known["patient_id"]) if known else None
    details = {k: v for k, v in {"age": facts.get("age"), "pregnant": facts.get("pregnant")}.items() if v is not None}
    if existing:
        return await store.put("users", {**existing, **details})
    uid = new_id("usr")
    return await store.put(
        "users",
        {
            "id": uid,
            "user_id": uid,
            "role": "patient",
            "name": name,
            "city": village,
            "language": worker.get("language") or "hi-IN",
            "source": "asha",
            "added_by": worker["id"],
            "onboarded": False,
            "status": "active",
            **details,
        },
    )


async def record_visit(groq: Groq, model: str, store: DocumentStore, worker: Doc, text: str, language: Language) -> Doc:
    payload = {
        "model": model,
        "messages": [{"role": "user", "content": EXTRACT.format(language=language.name, text=text[:1500])}],
        "temperature": 0.1,
        "max_completion_tokens": 600,
        **prompt.model_options(model),
    }
    facts = _parse(await groq.complete(payload))
    name = str(facts.get("name") or "Unnamed woman")[:60]
    village = str(facts["village"])[:60] if facts.get("village") else None
    risk = facts.get("risk") if facts.get("risk") in PRIORITY else "medium"
    findings = [str(item)[:80] for item in facts.get("findings") or []][:6]
    woman = await _woman(store, worker, name, village, facts)
    summary = str(facts.get("summary") or ", ".join(findings) or text)[:200]
    detail = f"{', '.join(findings)} · reported by ASHA {worker.get('name') or worker.get('phone', '')}"
    task = await tasks.open_task(store, woman, "asha_visit", f"Home visit: {summary}", detail, PRIORITY[risk])
    await timeline.record(store, woman["id"], "asha_visit", "Home visit by your ASHA", summary)
    return await store.put(
        "asha_visits",
        {
            "id": new_id("vis"),
            "user_id": worker["id"],
            "patient_id": woman["id"],
            "task_id": task["id"],
            "name": name,
            "village": village,
            "pregnant": facts.get("pregnant"),
            "weeks": facts.get("weeks"),
            "findings": findings,
            "risk": risk,
            "summary": summary,
            "reply": str(facts.get("reply") or "")[:300],
            "said": text[:1500],
        },
    )
