import asyncio

from carerelay.voice.providers.local_sim import LocalSimulationProvider


def test_local_provider_transcribes() -> None:
    frame = asyncio.run(LocalSimulationProvider().transcribe(b"pcm", "en"))
    assert frame.payload["language"] == "en"
