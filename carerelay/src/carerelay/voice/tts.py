from carerelay.voice.session import VoiceProvider


async def synthesize(provider: VoiceProvider, text: str, language: str) -> bytes:
    return await provider.synthesize(text, language)
