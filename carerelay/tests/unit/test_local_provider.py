import asyncio

from carerelay.voice.providers.local_sim import LocalSimulationProvider


def test_local_provider_synthesizes_text() -> None:
    audio = asyncio.run(LocalSimulationProvider().synthesize("Namaste", "hi"))
    assert audio
