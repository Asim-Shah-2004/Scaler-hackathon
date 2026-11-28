from app.agent import actions as act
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
        updated = await users.update(store, user, action.model_dump(exclude={"type"}))
        return await store.put("cards", proposals.profile(user, action)), updated
    if isinstance(action, act.Emergency):
        return await raise_emergency(store, user, action.reason, action.helplines), user
    card = BUILDERS[type(action)](user, action)
    duplicate = await _same_pending(store, user["id"], card)
    return (duplicate or await store.put("cards", card)), user


async def _same_pending(store: DocumentStore, user_id: str, card: Doc) -> Doc | None:
    waiting = await store.find("cards", user_id=user_id, status="proposed", limit=12)
    return next((c for c in waiting if c["type"] == card["type"] and c["lines"] == card["lines"]), None)


async def raise_emergency(store: DocumentStore, user: Doc, reason: str, keys: list[str] | tuple[str, ...]) -> Doc:
    await tasks.open_task(store, user, "emergency", "Emergency red flag", reason, "critical")
    await timeline.record(store, user["id"], "emergency", "Emergency help shown", reason)
    return await store.put("cards", proposals.emergency(user, reason, keys))


async def confirm(store: DocumentStore, user: Doc, card_id: str) -> tuple[Doc, Doc]:
    card = await _owned(store, user, card_id)
    if card["status"] != "proposed":
        return card, user
    return await store.put("cards", await effects.apply(store, user, card)), user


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
