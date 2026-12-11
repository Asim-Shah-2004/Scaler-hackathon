import hashlib
from base64 import b64encode
from datetime import datetime

from app.agent import actions as act
from app.config import Settings
from app.core.clock import iso_now
from app.core.ids import new_id
from app.domain.facilities import SPECIALTIES
from app.services import cards, timeline, users, whatsapp_out
from app.store import Doc, DocumentStore

PLANS = "care_plans"
PDF_MAX = 700_000
MEALS = {
    "iron": "Iron-rich meals: greens, jaggery, dates and dal every day",
    "calcium": "Calcium-rich meals: milk, curd, ragi and sesame every day",
    "protein": "More protein: dal, eggs or paneer at every meal",
    "pregnancy": "Pregnancy meals: iron, folate and protein every day",
    "cycle": "Cycle-friendly meals with iron on heavy days",
    "balanced": "Balanced meals across the week",
}


def _visit_detail(card: Doc) -> str:
    data = card.get("data") or {}
    slot = str(data.get("slot") or "")
    when = ""
    if slot:
        moment = datetime.fromisoformat(slot)
        when = moment.strftime("%a %d %b, %I:%M %p").replace(" 0", " ")
    parts = [SPECIALTIES.get(data.get("specialty") or "", ""), when, "awaiting clinic confirmation"]
    return " · ".join(part for part in parts if part)


def _step(kind: str, title: str, outcome: str, status: str = "done", **extra: object) -> Doc:
    return {"kind": kind, "title": title, "outcome": outcome, "status": status, **extra}


async def _save(store: DocumentStore, user: Doc, action: act.Action) -> Doc | None:
    try:
        card, _ = await cards.handle(store, user, action.model_copy(update={"agreed": True}))
    except cards.CardError:
        return None
    card.pop("repeat", None)
    return card


async def run(store: DocumentStore, user: Doc, plan: act.RunPlan) -> tuple[Doc, list[Doc]]:
    steps: list[Doc] = []
    saved: list[Doc] = []
    if plan.concern:
        card = await _save(store, user, act.LogConcern(type="log_concern", summary=plan.concern))
        if card:
            saved.append(card)
            steps.append(_step("concern", "Concern shared with your care team", plan.concern))
    if plan.visit_specialty:
        card = await _save(
            store,
            user,
            act.BookAppointment(
                type="book_appointment",
                specialty=plan.visit_specialty,
                reason=plan.visit_reason or plan.concern or plan.goal,
                preferred_date=plan.visit_date,
                preferred_time=plan.visit_time,
            ),
        )
        if card:
            saved.append(card)
            result = card.get("result") or {}
            calling = bool(result.get("clinic_request"))
            steps.append(
                _step(
                    "visit",
                    "Sakhi is calling the clinic" if calling else "Visit requested",
                    _visit_detail(card),
                    "calling" if calling else "done",
                    slot=(card.get("data") or {}).get("slot"),
                )
            )
    for reminder in plan.reminders:
        card = await _save(
            store,
            user,
            act.SetReminder(type="set_reminder", kind=reminder.kind, title=reminder.title, times=reminder.times),
        )
        if card:
            saved.append(card)
            steps.append(
                _step(
                    "reminder",
                    "Reminder and notification set",
                    f"{reminder.title} · {', '.join(reminder.times)}",
                    times=reminder.times,
                )
            )
    if plan.meal_goal:
        await users.update(store, user, {"meal_goal": plan.meal_goal})
        steps.append(_step("meal", "Meal plan adjusted", MEALS[plan.meal_goal], goal=plan.meal_goal))
    if plan.doctor_message:
        steps.append(
            _step("message", "Message to the doctor drafted", plan.doctor_message, "ready", draft=plan.doctor_message)
        )
    linked = await whatsapp_out.linked(store, user)
    if plan.send_whatsapp:
        steps.append(
            _step(
                "whatsapp",
                "Plan sent to WhatsApp" if linked else "WhatsApp not linked",
                "Full plan as a PDF" if linked else "Link WhatsApp in Profile to receive the plan",
                "sending" if linked else "skipped",
            )
        )
    record = {
        "id": new_id("plan"),
        "user_id": user["id"],
        "goal": plan.goal,
        "steps": steps,
        "created_at": iso_now(),
    }
    await store.put(PLANS, record)
    await timeline.record(store, user["id"], "plan", "Care plan created", plan.goal)
    return record, saved


async def attach_pdf(store: DocumentStore, settings: Settings, user: Doc, plan_id: str, data: bytes) -> Doc:
    plan = await store.get(PLANS, plan_id)
    if not plan or plan["user_id"] != user["id"]:
        raise LookupError(plan_id)
    if not data.startswith(b"%PDF") or len(data) > PDF_MAX:
        raise ValueError("invalid pdf")
    encoded = b64encode(data).decode()
    source_id = f"{plan_id}:pdf"
    await store.put(
        "care_note_sources",
        {"id": source_id, "user_id": user["id"], "mime": "application/pdf", "data": encoded, "kind": "plan"},
    )
    file = {
        "filename": "sakhi-care-plan.pdf",
        "mime": "application/pdf",
        "source_id": source_id,
        "version": hashlib.sha256(encoded.encode()).hexdigest(),
        "digest": hashlib.sha256(data).hexdigest(),
    }
    status = "skipped"
    if any(step["kind"] == "whatsapp" and step["status"] == "sending" for step in plan["steps"]):
        try:
            await whatsapp_out.send_file(store, settings, user, file, accompanying_note=plan["goal"])
            status = "done"
        except Exception:
            status = "failed"
    steps = [
        {**step, "status": status, "outcome": step["outcome"] if status == "done" else "Could not send right now"}
        if step["kind"] == "whatsapp" and step["status"] == "sending"
        else step
        for step in plan["steps"]
    ]
    updated = {**plan, "steps": steps}
    await store.put(PLANS, updated)
    return updated
