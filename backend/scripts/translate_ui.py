import argparse
import asyncio
import json
import re
from pathlib import Path

from app.config import get_settings
from app.providers.groq import Groq
from app.voice.languages import LANGUAGES

ENTRY = re.compile(r"^\s*(\w+): '(.*)',$")
PLACEHOLDER = re.compile(r"\{\w+\}")
BATCH = 45

RULES = """Translate the JSON values from English into {language} for a women's health voice app used by women
in small towns and villages in India. Use simple, warm, everyday {language} in its native script, the way people
actually speak, not formal textbook words. Sakhi is a woman: use feminine forms for her. Keep these unchanged:
placeholders in curly braces such as {{name}} and {{n}}, the names Sakhi and CARE RELAY, the brand "care relay",
numbers such as 102, 108, 112, 14416, 181, and the scheme names JSSK, PM-JAY and Ayushman Bharat. Keep "\\n" line
breaks. Keep values short; they are button and screen labels. Return only a JSON object with exactly the same keys."""


def read_source(path: Path) -> dict[str, str]:
    entries = {}
    for line in path.read_text().splitlines():
        match = ENTRY.match(line)
        if match:
            entries[match.group(1)] = match.group(2).replace("\\'", "'")
    return entries


def valid(source: dict[str, str], result: dict[str, object]) -> dict[str, str]:
    clean = {}
    for key, english in source.items():
        value = result.get(key)
        if isinstance(value, str) and value.strip() and set(PLACEHOLDER.findall(value)) == set(PLACEHOLDER.findall(english)):
            clean[key] = value.strip()
    return clean


async def translate_batch(groq: Groq, language: str, batch: dict[str, str]) -> dict[str, str]:
    payload = {
        "model": "openai/gpt-oss-120b",
        "messages": [
            {"role": "system", "content": RULES.format(language=language)},
            {"role": "user", "content": json.dumps(batch, ensure_ascii=False)},
        ],
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
        "include_reasoning": False,
        "reasoning_effort": "low",
    }
    for _ in range(3):
        try:
            return valid(batch, json.loads(await groq.complete(payload)))
        except (json.JSONDecodeError, Exception):
            await asyncio.sleep(1)
    return {}


async def translate_language(groq: Groq, code: str, source: dict[str, str], out: Path) -> None:
    target = out / f"{code}.json"
    existing = json.loads(target.read_text()) if target.exists() else {}
    missing = {k: v for k, v in source.items() if k not in existing}
    keys = list(missing)
    batches = [{k: missing[k] for k in keys[i : i + BATCH]} for i in range(0, len(keys), BATCH)]
    results = await asyncio.gather(*(translate_batch(groq, LANGUAGES[code].name, b) for b in batches))
    merged = {**existing, **{k: v for r in results for k, v in r.items()}}
    ordered = {k: merged[k] for k in source if k in merged}
    target.write_text(json.dumps(ordered, ensure_ascii=False, indent=2) + "\n")
    print(f"{code}: {len(ordered)}/{len(source)}")


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", default="../web/src/locales/en.ts")
    parser.add_argument("--out", default="../web/src/locales")
    parser.add_argument("--languages", nargs="*", default=[c for c in LANGUAGES if c != "en-IN"])
    args = parser.parse_args()
    source = read_source(Path(args.source))
    groq = Groq(get_settings().groq_keys, max_attempts=6)
    await asyncio.gather(*(translate_language(groq, code, source, Path(args.out)) for code in args.languages))


if __name__ == "__main__":
    asyncio.run(main())
