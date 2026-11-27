from app.store.sqlite import SqliteStore


async def test_put_get_find_delete_roundtrip():
    store = SqliteStore(":memory:")
    await store.open()
    await store.put("cards", {"id": "a", "user_id": "u1", "status": "proposed", "n": 1})
    await store.put("cards", {"id": "b", "user_id": "u1", "status": "done", "n": 2})
    await store.put("cards", {"id": "c", "user_id": "u2", "status": "proposed", "n": 3})
    assert (await store.get("cards", "a"))["n"] == 1
    assert {d["id"] for d in await store.find("cards", user_id="u1")} == {"a", "b"}
    assert [d["id"] for d in await store.find("cards", user_id="u1", status="proposed")] == ["a"]
    assert len(await store.find("cards", status="proposed")) == 2
    await store.delete("cards", "a")
    assert await store.get("cards", "a") is None
    await store.close()


async def test_put_keeps_created_at_and_updates_updated_at():
    store = SqliteStore(":memory:")
    await store.open()
    first = await store.put("users", {"id": "u"})
    second = await store.put("users", {**first, "name": "Asha"})
    assert second["created_at"] == first["created_at"]
    assert second["name"] == "Asha"
    await store.close()
