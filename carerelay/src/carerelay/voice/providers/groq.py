from carerelay.voice.session import VoiceFrame


class GroqVoiceProvider:
    mode = "groq"

    async def transcribe(self, frames: bytes, language: str = "hi") -> VoiceFrame:
        return VoiceFrame(kind="transcript", payload={"text": "", "language": language, "confidence": 0.0})

    async def synthesize(self, text: str, language: str = "hi") -> bytes:
        return text.encode("utf-8")
