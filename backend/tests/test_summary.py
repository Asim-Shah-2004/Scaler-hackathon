import asyncio

from app.services import memory
from app.store.sqlite import SqliteStore


class Fake:
    def __init__(self):
        self.calls = 0

    async def complete(self, payload):
        self.calls += 1
        return "She has back pain since Tuesday and a cat named Mithu."


def test_summary_refreshes_only_when_enough_new_history():
    async def run():
        store = SqliteStore(":memory:")
        await store.open()
        for i in range(45):
            await store.put("messages", {"id": f"m{i}", "user_id": "u1", "role": "user", "text": f"hi {i}", "ts": i})
        groq = Fake()
        await memory.refresh_summary(store, groq, "m", "u1")
        assert "Mithu" in await memory.summary(store, "u1")
        await memory.refresh_summary(store, groq, "m", "u1")
        assert groq.calls == 1

    asyncio.run(run())
