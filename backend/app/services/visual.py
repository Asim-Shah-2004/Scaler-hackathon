import logging
import re

import orjson
from pydantic import ValidationError

from app.agent import actions as act
from app.providers.groq import Groq, ProviderUnavailable
from app.store import Doc

logger = logging.getLogger(__name__)

WORTH = re.compile(
    r"\?|\b(?:worried|scared|normal|too much|should i|what (?:should|can|could)|how (?:much|many|long|do|can)|"
    r"which|why|is it|is this|eat|diet|tests?|signs?|symptoms?|pain|bleed\w*|discharge|tired|late|missed)\b",
    re.I,
)

INSTRUCTIONS = """You design one small on-screen graphic for a women's health voice assistant in India, or decide
none is needed. A graphic helps for a worried symptom question, a choice, numbers, foods, tests or steps.
No graphic for greetings, thanks, yes or no, small talk, or app commands.
Reply only with JSON: {"show": false} or {"show": true, "visual": {
"title": short question-style title,
"style": "compare" (usual vs hers vs see a doctor if) | "checklist" (warning signs or things to do) |
"steps" (what to do in order) | "bars" (numbers, each item has share 0-100) | "facts" (key points with value),
"intro": one plain sentence or null,
"items": 2 to 6 items {"label": 2-6 words, "value": short number or range or null, "share": int or null,
"note": under 12 words or null},
"source": "WHO", "NFHS-5", "ICMR" or "MoHFW" only if the fact is standard, else null,
"next": up to 3 {"label": 2-4 words, "say": what she would say to the assistant to do it}}}
Plain words a village woman understands. Never invent statistics; leave value null if unsure.
Write labels in {language}. Fit to her age if given."""


async def design(groq: Groq, model: str, text: str, language: str, age: int | None) -> Doc | None:
    if not WORTH.search(text):
        return None
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": INSTRUCTIONS.replace("{language}", language)},
            {"role": "user", "content": orjson.dumps({"she_said": text, "age": age}).decode()},
        ],
        "temperature": 0.3,
        "max_completion_tokens": 900,
        "response_format": {"type": "json_object"},
    }
    try:
        raw = orjson.loads(await groq.complete_structured(payload))
        if not raw.get("show"):
            return None
        return act.ShowVisual.model_validate({**raw["visual"], "type": "show_visual"}).model_dump(
            exclude={"agreed"}, exclude_none=True
        )
    except (ProviderUnavailable, ValidationError, orjson.JSONDecodeError, KeyError, TypeError, AttributeError) as error:
        logger.info("Visual skipped: %s", type(error).__name__)
        return None
