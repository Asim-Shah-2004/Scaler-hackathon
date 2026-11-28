from app.agent import actions as act
from app.services import cards, proposals
from app.store.sqlite import SqliteStore


async def store_with_user():
    store = SqliteStore(":memory:")
    await store.open()
    user = await store.put("users", {"id": "u1", "user_id": "u1", "phone": "+919876543210", "name": "Asha"})
    return store, user


async def test_heavy_painful_period_opens_coordinator_task():
    store, user = await store_with_user()
    card = await store.put(
        "cards", proposals.period(user, act.LogPeriod(type="log_period", start_date="2026-11-01", pain=9))
    )
    confirmed, _ = await cards.confirm(store, user, card["id"])
    tasks = await store.find("tasks", user_id="u1")
    assert confirmed["status"] == "confirmed" and tasks[0]["kind"] == "concern"


async def test_severity_sets_task_priority():
    store, user = await store_with_user()
    action = act.LogConcern(type="log_concern", summary="Severe pain", severity=5)
    card = await store.put("cards", proposals.concern(user, action))
    await cards.confirm(store, user, card["id"])
    assert (await store.find("tasks", user_id="u1"))[0]["priority"] == "high"


async def test_confirming_twice_has_no_double_effect():
    store, user = await store_with_user()
    card = await store.put("cards", proposals.callback(user, act.RequestCallback(type="request_callback", reason="x")))
    await cards.confirm(store, user, card["id"])
    await cards.confirm(store, user, card["id"])
    assert len(await store.find("tasks", user_id="u1")) == 1


async def test_repeated_concern_does_not_duplicate_task():
    store, user = await store_with_user()
    for summary in ("Painful periods", "painful periods "):
        card = await store.put("cards", proposals.concern(user, act.LogConcern(type="log_concern", summary=summary)))
        await cards.confirm(store, user, card["id"])
    assert len(await store.find("tasks", user_id="u1")) == 1


async def test_identical_pending_card_is_reused():
    store, user = await store_with_user()
    action = act.SetReminder(type="set_reminder", title="Iron", times=["21:00"])
    first, _ = await cards.handle(store, user, action)
    second, _ = await cards.handle(store, user, action)
    assert first["id"] == second["id"]


async def test_same_visit_is_not_booked_twice():
    store, user = await store_with_user()
    action = act.BookAppointment(type="book_appointment", specialty="gynaecology", preferred_time="11:00")
    for _ in range(2):
        card = await store.put("cards", proposals.appointment({**user, "city": "Pune"}, action))
        await cards.confirm(store, user, card["id"])
    assert len(await store.find("appointments", user_id="u1")) == 1
    assert len(await store.find("reminders", user_id="u1")) == 1


async def test_agreed_action_is_saved_at_once():
    store, user = await store_with_user()
    action = act.SetReminder(type="set_reminder", title="Iron", times=["21:00"], agreed=True)
    card, _ = await cards.handle(store, user, action)
    assert card["status"] == "confirmed"
    assert len(await store.find("reminders", user_id="u1")) == 1


async def test_unagreed_action_waits_for_her():
    store, user = await store_with_user()
    card, _ = await cards.handle(store, user, act.SetReminder(type="set_reminder", title="Iron", times=["21:00"]))
    assert card["status"] == "proposed"
    assert await store.find("reminders", user_id="u1") == []


def test_agreed_flag_is_not_stored_in_card_data():
    action = act.parse({"actions": [{"type": "log_concern", "summary": "Cramps", "agreed": True}]})[0]
    assert action.agreed and "agreed" not in action.model_dump()
