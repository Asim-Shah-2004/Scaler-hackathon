import base64

import httpx
import pytest

from app.providers.errors import ProviderUnavailable
from app.providers.sarvam import Sarvam


def sarvam() -> Sarvam:
    return Sarvam("key", "saaras:v3", "bulbul:v3", "")


async def test_transcribe_returns_transcript(mock_http):
    seen = mock_http(lambda request: httpx.Response(200, json={"transcript": "मुझे दर्द है"}))
    assert await sarvam().transcribe(b"x", "a.webm", "audio/webm", "hi-IN") == "मुझे दर्द है"
    assert seen[0].headers["api-subscription-key"] == "key"


async def test_synthesize_decodes_first_audio(mock_http):
    seen = mock_http(lambda request: httpx.Response(200, json={"audios": [base64.b64encode(b"ID3data").decode()]}))
    assert await sarvam().synthesize("नमस्ते", "hi-IN") == b"ID3data"
    assert b'"output_audio_codec":"mp3"' in seen[0].content.replace(b" ", b"")


async def test_errors_become_provider_unavailable(mock_http):
    mock_http(lambda request: httpx.Response(429))
    with pytest.raises(ProviderUnavailable):
        await sarvam().synthesize("x", "hi-IN")


def test_not_configured_without_key():
    assert Sarvam("", "a", "b").configured is False
