import re
from collections import Counter

from app.store import Doc, DocumentStore

WORDS = re.compile(r"[^\W\d_]+", re.UNICODE)
COMMON = {
    "about",
    "again",
    "could",
    "from",
    "have",
    "more",
    "please",
    "remember",
    "show",
    "tell",
    "that",
    "the",
    "them",
    "there",
    "this",
    "what",
    "when",
    "where",
    "with",
    "would",
    "you",
    "your",
}


def _terms(text: str) -> set[str]:
    return {word for word in WORDS.findall(text.casefold()) if len(word) >= 3 and word not in COMMON}


async def messages(store: DocumentStore, user_id: str, limit: int = 60) -> list[Doc]:
    rows = await store.find("messages", user_id=user_id, limit=limit)
    return sorted(rows, key=lambda item: (item.get("ts", 0), item["id"]))


def select_history(rows: list[Doc], query: str, recent: int = 16) -> list[Doc]:
    """Keep the latest exchanges and retrieve a few older ones relevant to this turn."""
    older, latest = rows[:-recent], rows[-recent:]
    terms = _terms(query)
    if not terms or not older:
        return latest
    term_sets = [_terms(row.get("text", "")) for row in older]
    frequency = Counter(term for group in term_sets for term in terms & group)
    ranked = sorted(
        ((sum(1 / frequency[term] for term in terms & group), index) for index, group in enumerate(term_sets)),
        reverse=True,
    )
    keep: set[int] = set()
    for score, index in ranked[:3]:
        if not score:
            break
        keep.add(index)
        other = index + (1 if older[index].get("role") == "user" else -1)
        if 0 <= other < len(older) and older[other].get("role") != older[index].get("role"):
            keep.add(other)
    return [older[index] for index in sorted(keep)] + latest
