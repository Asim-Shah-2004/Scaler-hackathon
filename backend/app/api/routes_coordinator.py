from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.api.deps import ContainerDep, CoordinatorDep
from app.services import benefits, doctor_note, home, tasks, users

router = APIRouter(prefix="/v1/coordinator", tags=["coordinator"])


class TaskPatch(BaseModel):
    status: Literal["open", "in_progress", "done"] | None = None
    note: str | None = Field(None, max_length=500)


@router.get("/tasks")
async def task_queue(c: ContainerDep, _: CoordinatorDep, status: str | None = None) -> dict[str, object]:
    every = await tasks.queue(c.store, None)
    visible = [task for task in every if status is None or task["status"] == status]
    return {"tasks": visible, "stats": tasks.stats(every)}


@router.patch("/tasks/{task_id}")
async def update_task(task_id: str, body: TaskPatch, c: ContainerDep, me: CoordinatorDep) -> dict[str, object]:
    task = await c.store.get("tasks", task_id)
    if not task:
        raise HTTPException(404, "Task not found")
    return await tasks.update(c.store, task, body.status, body.note, me.get("name") or "Coordinator")


@router.get("/patients/{user_id}")
async def patient(user_id: str, c: ContainerDep, _: CoordinatorDep) -> dict[str, object]:
    user = await c.store.get("users", user_id)
    if not user:
        raise HTTPException(404, "Patient not found")
    snapshot = await home.snapshot(c.store, user)
    snapshot["profile"] = {**users.public(user), "phone_full": user.get("phone")}
    snapshot["benefits"] = benefits.for_user(user)
    snapshot["doctor_note"] = await doctor_note.latest(c.store, user)
    return snapshot
