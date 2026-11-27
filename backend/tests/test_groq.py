import httpx
import pytest

from app.providers.errors import ProviderNotConfigured, ProviderUnavailable
from app.providers.groq import Groq

SSE = (
    'data: {"choices":[{"delta":{"content":"नम"}}]}\n\n'
    'data: {"choices":[{"delta":{"content":"स्ते"}}]}\n\n'
    "data: [DONE]\n\n"
)


async def collect(groq: Groq) -> str:
    return "".join([d async for d in groq.stream_chat({"model": "m", "messages": []})])


async def test_streams_sse_deltas(mock_http):
    mock_http(lambda request: httpx.Response(200, text=SSE))
    assert await collect(Groq(["k1"])) == "नमस्ते"


async def test_fails_over_to_next_key_on_rate_limit(mock_http):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.headers["authorization"] == "Bearer k1":
            return httpx.Response(429, headers={"retry-after": "7"})
        return httpx.Response(200, text=SSE)

    seen = mock_http(handler)
    groq = Groq(["k1", "k2"])
    assert await collect(groq) == "नमस्ते"
    assert [r.headers["authorization"] for r in seen] == ["Bearer k1", "Bearer k2"]
    assert groq.pool.healthy() == 1


async def test_raises_when_all_keys_fail(mock_http):
    mock_http(lambda request: httpx.Response(503))
    with pytest.raises(ProviderUnavailable):
        await collect(Groq(["k1", "k2"]))


async def test_not_configured_without_keys():
    with pytest.raises(ProviderNotConfigured):
        await collect(Groq([]))


async def test_transcription_sends_language_and_model(mock_http):
    seen = mock_http(lambda request: httpx.Response(200, json={"text": " हाँ "}))
    text = await Groq(["k1"]).transcribe(b"aud", "a.webm", "audio/webm", "whisper-large-v3-turbo", "hi-IN")
    assert text == "हाँ"
    body = seen[0].content
    assert b"whisper-large-v3-turbo" in body and b'name="language"\r\n\r\nhi' in body


async def test_falls_back_to_second_model_when_primary_unavailable(mock_http):
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503) if b'"model":"small"' in request.content else httpx.Response(200, text=SSE)

    seen = mock_http(handler)
    groq = Groq(["k1"], max_attempts=1, fallback_model="big")
    text = "".join([d async for d in groq.stream_chat({"model": "small", "messages": []})])
    assert text == "नमस्ते"
    assert [b'"model":"big"' in r.content for r in seen] == [False, True]
