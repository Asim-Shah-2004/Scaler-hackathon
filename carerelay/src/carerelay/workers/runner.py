import asyncio


class WorkerRunner:
    def __init__(self, interval_seconds: float = 1.0) -> None:
        self.interval_seconds = interval_seconds
        self._running = False

    async def run(self) -> None:
        self._running = True
        while self._running:
            await asyncio.sleep(self.interval_seconds)

    def stop(self) -> None:
        self._running = False
