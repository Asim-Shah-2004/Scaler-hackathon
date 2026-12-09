from typing import Any

from app.core.ids import stable_hash
from app.domain.facilities import canonical_city
from app.store import Doc, DocumentStore

PROFILE_FIELDS = (
    "name",
    "age",
    "gender",
    "cycle_stage",
    "city",
    "lat",
    "lon",
    "language",
    "pregnant",
    "due_date",
    "discreet",
    "onboarded",
    "topics",
    "profile_preferences",
    "period_alias",
    "state",
    "children",
    "low_income",
)


def user_id_for(phone: str) -> str:
    return f"usr_{stable_hash('phone:' + phone, 20)}"


def mask(phone: str | None) -> str:
    return f"{phone[:3]} ••••• {phone[-4:]}" if phone and len(phone) > 7 else "hidden"


async def ensure(store: DocumentStore, phone: str, role: str) -> Doc:
    uid = user_id_for(phone)
    existing = await store.get("users", uid)
    if existing:
        if existing.get("role") != role:
            existing = await store.put("users", {**existing, "role": role})
        return existing
    return await store.put(
        "users",
        {
            "id": uid,
            "user_id": uid,
            "phone": phone,
            "role": role,
            "language": "en-IN",
            "onboarded": False,
            "discreet": False,
            "status": "active",
        },
    )


async def update(store: DocumentStore, user: Doc, changes: dict[str, Any]) -> Doc:
    clean = {key: value for key, value in changes.items() if key in PROFILE_FIELDS and value is not None}
    if isinstance(clean.get("city"), str):
        clean["city"] = canonical_city(clean["city"]) or clean["city"].strip()
    return await store.put("users", {**user, **clean}) if clean else user


def public(user: Doc) -> Doc:
    return {
        "id": user["id"],
        "role": user.get("role", "patient"),
        "phone": mask(user.get("phone")),
        **{key: user.get(key) for key in PROFILE_FIELDS},
    }
