from functools import cache
from pathlib import Path

import orjson

from app.store import Doc

DATA = Path(__file__).resolve().parent.parent / "domain" / "schemes.json"
CITY_STATE = {
    "mumbai": "Maharashtra", "pune": "Maharashtra", "nagpur": "Maharashtra", "nashik": "Maharashtra",
    "thane": "Maharashtra", "aurangabad": "Maharashtra", "bhopal": "Madhya Pradesh", "indore": "Madhya Pradesh",
    "gwalior": "Madhya Pradesh", "jabalpur": "Madhya Pradesh", "lucknow": "Uttar Pradesh", "kanpur": "Uttar Pradesh",
    "varanasi": "Uttar Pradesh", "agra": "Uttar Pradesh", "prayagraj": "Uttar Pradesh", "patna": "Bihar",
    "gaya": "Bihar", "jaipur": "Rajasthan", "jodhpur": "Rajasthan", "udaipur": "Rajasthan", "kota": "Rajasthan",
    "ahmedabad": "Gujarat", "surat": "Gujarat", "vadodara": "Gujarat", "rajkot": "Gujarat", "bengaluru": "Karnataka",
    "bangalore": "Karnataka", "mysuru": "Karnataka", "mysore": "Karnataka", "chennai": "Tamil Nadu",
    "coimbatore": "Tamil Nadu", "madurai": "Tamil Nadu", "hyderabad": "Telangana", "warangal": "Telangana",
    "visakhapatnam": "Andhra Pradesh", "vijayawada": "Andhra Pradesh", "guntur": "Andhra Pradesh",
    "kochi": "Kerala", "thiruvananthapuram": "Kerala", "kozhikode": "Kerala", "kolkata": "West Bengal",
    "howrah": "West Bengal", "bhubaneswar": "Odisha", "cuttack": "Odisha", "ludhiana": "Punjab",
    "amritsar": "Punjab", "delhi": "Delhi", "new delhi": "Delhi",
}  # fmt: skip
QUESTIONS = {
    "state": "which state you live in",
    "pregnant": "whether you are pregnant",
    "children": "how many children you have",
    "age": "your age",
    "low_income": "whether your family has a BPL or ration card",
    "daughter": "whether you have a young daughter",
}


@cache
def schemes() -> tuple[Doc, ...]:
    if not DATA.exists():
        return ()
    return tuple(item for item in orjson.loads(DATA.read_bytes()) if isinstance(item, dict) and item.get("id"))


def state_of(user: Doc) -> str | None:
    return user.get("state") or CITY_STATE.get(str(user.get("city") or "").strip().lower())


def _check(scheme: Doc, user: Doc) -> tuple[bool, list[str]]:
    rule = scheme.get("eligibility") or {}
    unknown: list[str] = []
    state = state_of(user)
    if rule.get("states"):
        if state is None:
            unknown.append("state")
        elif state not in rule["states"]:
            return False, []
    if rule.get("pregnant"):
        if user.get("pregnant") is False:
            return False, []
        if user.get("pregnant") is None:
            unknown.append("pregnant")
    children = user.get("children")
    if rule.get("first_child_only") or rule.get("max_children") is not None:
        limit = 1 if rule.get("first_child_only") else int(rule["max_children"])
        if children is None:
            unknown.append("children")
        elif children > limit or (rule.get("first_child_only") and user.get("pregnant") and children >= 1):
            return False, []
    if rule.get("girl_child"):
        unknown.append("daughter")
    age = user.get("age")
    if rule.get("min_age") or rule.get("max_age"):
        if age is None:
            unknown.append("age")
        elif (rule.get("min_age") and age < rule["min_age"]) or (rule.get("max_age") and age > rule["max_age"]):
            return False, []
    if rule.get("bpl_or_low_income"):
        if user.get("low_income") is False:
            return False, []
        if user.get("low_income") is None:
            unknown.append("low_income")
    return True, unknown


def _public(scheme: Doc, unknown: list[str]) -> Doc:
    keys = ("id", "name", "short", "level", "category", "benefit", "amount_inr", "documents", "how_to_apply")
    return {
        **{key: scheme.get(key) for key in keys},
        "helpline": scheme.get("helpline"),
        "source_url": scheme.get("source_url"),
        "conditions": (scheme.get("eligibility") or {}).get("notes"),
        "needs": unknown,
        "status": scheme.get("status", "active"),
    }


def for_user(user: Doc) -> Doc:
    if user.get("gender") == "male":
        return {"eligible": [], "possible": [], "total_inr": 0, "ask": [], "state": state_of(user)}
    eligible, possible = [], []
    for scheme in schemes():
        fits, unknown = _check(scheme, user)
        if fits:
            (possible if unknown else eligible).append(_public(scheme, unknown))
    total = sum(item["amount_inr"] or 0 for item in eligible if item["status"] == "active")
    asked = {need for item in possible for need in item["needs"] if need != "daughter"}
    return {
        "eligible": eligible,
        "possible": possible,
        "total_inr": total,
        "ask": [QUESTIONS[key] for key in QUESTIONS if key in asked],
        "state": state_of(user),
    }


def brief(user: Doc) -> Doc:
    found = for_user(user)
    return {
        "eligible": [f"{item['short'] or item['name']}: {item['benefit']}" for item in found["eligible"][:8]],
        "possible_if_confirmed": [item["short"] or item["name"] for item in found["possible"][:8]],
        "total_cash_inr": found["total_inr"],
        "to_check_ask_her": found["ask"],
    }


def message(user: Doc) -> str | None:
    found = for_user(user)
    if not found["eligible"] and not found["possible"]:
        return None
    lines = ["Government benefits you may get"]
    if found["total_inr"]:
        lines.append(f"Cash support you may be eligible for: about Rs {found['total_inr']:,}")
    for item in found["eligible"][:8]:
        lines.append(
            f"\n{item['name']}\n{item['benefit']}\nHow to apply: {item['how_to_apply']}"
            + (f"\nDocuments: {', '.join(item['documents'])}" if item.get("documents") else "")
        )
    if found["possible"]:
        names = ", ".join(item["short"] or item["name"] for item in found["possible"][:6])
        lines.append(f"\nAlso possible once we confirm a few details: {names}")
    lines.append("\nPlease confirm with your ASHA worker, anganwadi or nearest health centre.")
    return "\n".join(lines)
