from app.agent import actions as act
from app.domain import body_regions
from app.services import effects, proposals, tasks, timeline, users
from app.store import Doc, DocumentStore

BUILDERS = {
    act.LogConcern: proposals.concern,
    act.BookAppointment: proposals.appointment,
    act.SetReminder: proposals.reminder,
    act.LogPeriod: proposals.period,
    act.RecordBarrier: proposals.barrier,
    act.RequestCallback: proposals.callback,
    act.ReferNearer: proposals.referral,
    act.ShowInfo: proposals.info,
}


class CardError(LookupError):
    pass


async def handle(store: DocumentStore, user: Doc, action: act.Action) -> tuple[Doc, Doc]:
    if isinstance(action, act.ConfirmCard):
        return await confirm(store, user, action.card_id)
    if isinstance(action, act.CancelCard):
        return await dismiss(store, user, action.card_id), user
    if isinstance(action, act.UpdateProfile):
        patch = action.model_dump(exclude={"type"}, exclude_none=True)
        if action.profile_preferences:
            prior = user.get("profile_preferences") or []
            patch["profile_preferences"] = list(dict.fromkeys([*action.profile_preferences, *prior]))[:10]
        updated = await users.update(store, user, patch)
        return await store.put("cards", proposals.profile(user, action)), updated
    if isinstance(action, act.Emergency):
        return await raise_emergency(store, user, action.reason, action.helplines), user
    card = BUILDERS[type(action)](user, action)
    existing = await _recent_same(store, user["id"], card)
    if existing and not (action.agreed and existing["status"] == "proposed"):
        return {**existing, "repeat": True}, user
    stored = existing or await store.put("cards", card)
    if action.agreed and stored["status"] == "proposed":
        stored = await store.put("cards", await effects.apply(store, user, stored))
    return stored, user


def signature(card: Doc) -> tuple[object, ...]:
    data = card.get("data") or {}
    keys = {
        "concern": (
            data.get("specialty"),
            body_regions.guess(f"{data.get('summary', '')} {' '.join(data.get('symptoms') or [])}")
            or data.get("region"),
            body_regions.symptoms(str(data.get("summary", ""))),
        ),
        "appointment": (data.get("specialty"), data.get("preferred_date"), data.get("mode")),
        "reminder": (str(data.get("title", "")).strip().lower(), tuple(data.get("times") or ())),
        "period": (data.get("start_date"),),
        "barrier": (data.get("barrier"),),
        "callback": (),
        "referral": (data.get("specialty"),),
        "info": (str(data.get("title", "")).strip().lower(), tuple(data.get("points") or ())[:1]),
    }
    return (card["type"], *keys.get(card["type"], (card.get("id"),)))


async def _recent_same(store: DocumentStore, user_id: str, card: Doc) -> Doc | None:
    recent = await store.find("cards", user_id=user_id, limit=20)
    wanted = signature(card)
    return next(
        (c for c in recent if c["status"] in ("proposed", "confirmed", "done") and signature(c) == wanted), None
    )


async def raise_emergency(store: DocumentStore, user: Doc, reason: str, keys: list[str] | tuple[str, ...]) -> Doc:
    await tasks.open_task(store, user, "emergency", "Emergency red flag", reason, "critical")
    await timeline.record(store, user["id"], "emergency", "Emergency help shown", reason)
    return await store.put("cards", proposals.emergency(user, reason, keys))


async def confirm(store: DocumentStore, user: Doc, card_id: str) -> tuple[Doc, Doc]:
    card = await _owned(store, user, card_id)
    if card["status"] != "proposed":
        return card, user
    return await store.put("cards", await effects.apply(store, user, card)), user


async def reschedule(store: DocumentStore, user: Doc, card_id: str, slot: str) -> Doc:
    card = await _owned(store, user, card_id)
    movable = card["type"] == "appointment" and card["status"] in ("proposed", "confirmed")
    if not movable or slot not in card.get("slots", []):
        raise CardError(card_id)
    old = card["data"]["slot"]
    result = card.get("result") or {}
    if card["status"] == "confirmed":
        await effects.move_appointment(store, user, result, slot)
    lines = [{**line, "v": slot} if line["k"] == "when" else line for line in card["lines"]]
    others = [s for s in card["slots"] if s != slot] + [old]
    return await store.put("cards", {**card, "data": {**card["data"], "slot": slot}, "lines": lines, "slots": others})


async def undo(store: DocumentStore, user: Doc, card_id: str) -> Doc:
    card = await _owned(store, user, card_id)
    if card["status"] != "confirmed":
        return card
    return await store.put("cards", await effects.undo(store, user, card))


async def undo_last(store: DocumentStore, user: Doc) -> Doc | None:
    saved = await store.find("cards", user_id=user["id"], status="confirmed", limit=5)
    latest = max(saved, key=lambda card: card.get("updated_at", ""), default=None)
    return await undo(store, user, latest["id"]) if latest else None


async def dismiss(store: DocumentStore, user: Doc, card_id: str) -> Doc:
    card = await _owned(store, user, card_id)
    if card["status"] != "proposed":
        return card
    return await store.put("cards", {**card, "status": "dismissed"})


async def pending(store: DocumentStore, user_id: str) -> list[Doc]:
    return await store.find("cards", user_id=user_id, status="proposed", limit=6)


async def _owned(store: DocumentStore, user: Doc, card_id: str) -> Doc:
    card = await store.get("cards", card_id)
    if not card or card.get("user_id") != user["id"]:
        raise CardError(card_id)
    return card
