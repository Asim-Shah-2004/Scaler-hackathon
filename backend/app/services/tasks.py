import asyncio

from app.core.ids import new_id
from app.services import timeline
from app.services.users import mask
from app.store import Doc, DocumentStore

PRIORITY_RANK = {"critical": 0, "high": 1, "medium": 2, "low": 3}
STATUS_FLOW = ("open", "in_progress", "done")
PATIENT_UPDATES = {
    "open": "Your care request was reopened",
    "in_progress": "Your care coordinator is working on this",
    "done": "Your care coordinator closed this request",
}


def patient_view(user: Doc) -> Doc:
    return {
        "name": user.get("name") or "Unnamed",
        "phone": user.get("phone"),
        "phone_masked": mask(user.get("phone")),
        "city": user.get("city"),
        "language": user.get("language"),
        "age": user.get("age"),
        "pregnant": user.get("pregnant"),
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
            "patient": patient_view(user),
            "notes": [],
        },
    )


async def find_open(store: DocumentStore, user_id: str, kind: str, title: str) -> Doc | None:
    mine = await store.find("tasks", user_id=user_id, limit=100)
    wanted = title.strip().lower()
    return next(
        (t for t in mine if t["kind"] == kind and t["status"] != "done" and t["title"].strip().lower() == wanted), None
    )


async def queue(store: DocumentStore, status: str | None) -> list[Doc]:
    tasks = await store.find("tasks", status=status, limit=300)
    ids = sorted({task["user_id"] for task in tasks})
    people = dict(zip(ids, await asyncio.gather(*(store.get("users", uid) for uid in ids)), strict=True))
    tasks = [
        {**task, "patient": patient_view(people[task["user_id"]])} if people.get(task["user_id"]) else task
        for task in tasks
    ]
    return sorted(tasks, key=lambda task: (PRIORITY_RANK.get(task.get("priority", "low"), 9), task["created_at"]))


async def update(store: DocumentStore, task: Doc, status: str | None, note: str | None, by: str) -> Doc:
    changed = {**task}
    if status and status in STATUS_FLOW and status != task["status"]:
        changed["status"] = status
        changed["assigned_name"] = by if status != "open" else None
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
