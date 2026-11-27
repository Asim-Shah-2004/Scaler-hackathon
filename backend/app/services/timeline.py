from app.core.ids import new_id
from app.store import Doc, DocumentStore


async def record(store: DocumentStore, user_id: str, kind: str, title: str, detail: str = "") -> Doc:
    return await store.put(
        "events", {"id": new_id("evt"), "user_id": user_id, "kind": kind, "title": title, "detail": detail}
    )


async def recent(store: DocumentStore, user_id: str, limit: int = 30) -> list[Doc]:
    return await store.find("events", user_id=user_id, limit=limit)
