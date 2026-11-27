import asyncio

import pytest

from app.providers.errors import ProviderUnavailable
from app.voice.stt import SpeechToText
from app.voice.tts import TextToSpeech


class Provider:
    def __init__(self, configured=True, fail=False, text="ok"):
        self.configured = configured
        self.fail = fail
        self.text = text
        self.calls = 0

    async def transcribe(self, *args):
        self.calls += 1
        if self.fail:
            raise ProviderUnavailable("down")
        return self.text

    async def synthesize(self, text, language):
        self.calls += 1
        await asyncio.sleep(0.01)
        if self.fail:
            raise ProviderUnavailable("down")
        return text.encode()


async def test_stt_prefers_sarvam_then_falls_back_to_groq():
    sarvam, groq = Provider(fail=True), Provider(text="fallback")
    result = await SpeechToText(sarvam, groq, "whisper").transcribe(b"x", "audio/webm;codecs=opus", "hi-IN")
    assert (result.text, result.provider) == ("fallback", "groq")


async def test_stt_raises_when_only_sarvam_fails():
    with pytest.raises(ProviderUnavailable):
        await SpeechToText(Provider(fail=True), Provider(configured=False), "w").transcribe(b"x", "audio/webm", "hi-IN")


async def test_tts_coalesces_and_caches_identical_phrases():
    provider = Provider()
    tts = TextToSpeech(provider)
    first, second = await asyncio.gather(tts.speak("नमस्ते", "hi-IN"), tts.speak("नमस्ते", "hi-IN"))
    third = await tts.speak("नमस्ते", "hi-IN")
    assert first == second == third and provider.calls == 1


async def test_tts_returns_none_on_failure_or_without_key():
    assert await TextToSpeech(Provider(fail=True)).speak("x", "hi-IN") is None
    assert await TextToSpeech(Provider(configured=False)).speak("x", "hi-IN") is None
