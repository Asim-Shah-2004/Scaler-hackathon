from carerelay.voice.session import VoiceFrame, VoiceProvider


class LocalSimulationProvider:
    mode = "local_simulation"

    async def transcribe(self, frames: bytes, language: str = "hi") -> VoiceFrame:
        return VoiceFrame(kind="transcript", payload={"text": "pain", "language": language, "confidence": 0.99})

    async def synthesize(self, text: str, language: str = "hi") -> bytes:
        return text.encode("utf-8")


provider: VoiceProvider = LocalSimulationProvider()
