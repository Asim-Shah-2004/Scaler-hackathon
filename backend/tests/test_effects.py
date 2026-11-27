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
