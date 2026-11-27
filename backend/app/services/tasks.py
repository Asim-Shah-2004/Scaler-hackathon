from app.core.ids import new_id
from app.services import timeline
from app.services.users import mask
from app.store import Doc, DocumentStore

PRIORITY_RANK = {"critical": 0, "high": 1, "medium": 2, "low": 3}
STATUS_FLOW = ("open", "in_progress", "done")
PATIENT_UPDATES = {
    "in_progress": "Your care coordinator is working on this",
    "done": "Your care coordinator closed this request",
}


async def open_task(
    store: DocumentStore, user: Doc, kind: str, title: str, detail: str, priority: str = "medium"
) -> Doc:
    return await store.put(
        "tasks",
        {
            "id": new_id("tsk"),
            "user_id": user["id"],
            "kind": kind,
            "status": "open",
            "priority": priority,
            "title": title,
            "detail": detail,
            "patient": {
                "name": user.get("name") or "Unnamed",
                "phone": user.get("phone"),
                "phone_masked": mask(user.get("phone")),
                "city": user.get("city"),
                "language": user.get("language"),
                "age": user.get("age"),
                "pregnant": user.get("pregnant"),
            },
            "notes": [],
        },
    )


async def queue(store: DocumentStore, status: str | None) -> list[Doc]:
    tasks = await store.find("tasks", status=status, limit=300)
    return sorted(tasks, key=lambda task: (PRIORITY_RANK.get(task.get("priority", "low"), 9), task["created_at"]))


async def update(store: DocumentStore, task: Doc, status: str | None, note: str | None, by: str) -> Doc:
    changed = {**task}
    if status and status in STATUS_FLOW and status != task["status"]:
        changed["status"] = status
        await timeline.record(store, task["user_id"], "coordinator", PATIENT_UPDATES[status], task["title"])
    if note:
        changed["notes"] = [*task.get("notes", []), {"by": by, "text": note[:500]}]
        await timeline.record(
            store, task["user_id"], "coordinator_note", "Message from your care coordinator", note[:500]
        )
    return await store.put("tasks", changed)


def stats(tasks: list[Doc]) -> dict[str, int]:
    result = {status: 0 for status in STATUS_FLOW}
    for task in tasks:
        result[task.get("status", "open")] = result.get(task.get("status", "open"), 0) + 1
    result["urgent"] = sum(
        1 for task in tasks if task.get("priority") in {"critical", "high"} and task.get("status") != "done"
    )
    return result
