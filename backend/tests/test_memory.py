from datetime import timedelta

from app.core.clock import now
from app.services import memory
from app.store.sqlite import SqliteStore


async def setup():
    store = SqliteStore(":memory:")
    await store.open()
    user = await store.put("users", {"id": "u1", "user_id": "u1", "name": "Asha"})
    return store, user


async def test_recent_visit_and_medicine_day_are_remembered():
    store, user = await setup()
    yesterday = (now() - timedelta(days=1)).isoformat(timespec="minutes")
    await store.put(
        "appointments",
        {"id": "a1", "user_id": "u1", "status": "booked", "slot": yesterday, "specialty": "gynaecology"},
    )
    started = (now() - timedelta(days=4)).isoformat(timespec="seconds")
    home = {"reminders": [{"kind": "medicine", "title": "Iron", "created_at": started}], "cycle": {}}
    found = await memory.facts(store, user, home)
    assert [f["kind"] for f in found] == ["visit_done", "medicine_day"]
    assert found[1]["day"] == 5


async def test_nothing_to_remember_for_a_new_user():
    store, user = await setup()
    assert await memory.facts(store, user, {"reminders": [], "cycle": {}}) == []


async def test_late_period_is_not_raised_in_pregnancy_and_clinic_visits_count():
    store, user = await setup()
    user = await store.put("users", {**user, "pregnant": True})
    soon = (now() + timedelta(hours=20)).isoformat(timespec="minutes")
    await store.put(
        "appointments",
        {"id": "a2", "user_id": "u1", "status": "confirmed", "slot": soon, "specialty": "gynaecology"},
    )
    found = await memory.facts(store, user, {"reminders": [], "cycle": {"days_until_next": -14}})
    assert [f["kind"] for f in found] == ["visit_soon"]
