import asyncio

from carerelay.workers.runner import WorkerRunner


async def main() -> None:
    await WorkerRunner().run()


if __name__ == "__main__":
    asyncio.run(main())
