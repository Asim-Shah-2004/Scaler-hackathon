from carerelay.voice.session import VoiceFrame, VoiceProvider


async def transcribe(provider: VoiceProvider, pcm16: bytes, language: str) -> VoiceFrame:
    return await provider.transcribe(pcm16, language)
