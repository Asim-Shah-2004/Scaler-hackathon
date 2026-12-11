import logging
from collections.abc import AsyncIterator
from typing import Any

import httpx
import orjson

from app.core.http import client
from app.providers.errors import ProviderNotConfigured, ProviderUnavailable
from app.providers.keypool import KeyPool

BASE_URL = "https://api.groq.com/openai/v1"
logger = logging.getLogger(__name__)
RETRYABLE = {401, 403, 408, 409, 413, 429, 500, 502, 503, 504}


class TooLarge(ProviderUnavailable):
    pass


def shrink(payload: dict[str, Any]) -> dict[str, Any]:
    messages = payload["messages"]
    rules, _, context = messages[0]["content"].partition("\n\nContext:\n")
    system = {**messages[0], "content": f"{rules}\n\nContext:\n{context[:2500]}" if context else rules}
    return {**payload, "messages": [system, messages[-1]], "max_completion_tokens": 700}


class Groq:
    def __init__(self, keys: list[str], max_attempts: int = 4, fallback_model: str = "") -> None:
        self.pool = KeyPool(keys)
        self._max_attempts = max_attempts
        self._fallback = fallback_model

    @property
    def configured(self) -> bool:
        return len(self.pool) > 0

    def _keys(self) -> list[str]:
        if not self.configured:
            raise ProviderNotConfigured("GROQ_API_KEYS not set")
        return self.pool.order()[: self._max_attempts]

    def _penalize(self, key: str, response: httpx.Response | None) -> None:
        wait = None
        if response is not None and response.headers.get("retry-after", "").replace(".", "").isdigit():
            wait = min(float(response.headers["retry-after"]), 60.0)
        if response is not None and response.status_code in {401, 403}:
            wait = 3600.0
        self.pool.rest(key, wait)

    async def stream_chat(self, payload: dict[str, Any]) -> AsyncIterator[str]:
        models = [payload["model"]] + (
            [self._fallback] if self._fallback and self._fallback != payload["model"] else []
        )
        for index, model in enumerate(models):
            started = False
            try:
                try:
                    async for delta in self._stream_model({**payload, "model": model}):
                        started = True
                        yield delta
                    return
                except TooLarge:
                    logger.warning("Groq request too large, retrying smaller")
                async for delta in self._stream_model({**shrink(payload), "model": model}):
                    started = True
                    yield delta
                return
            except ProviderUnavailable:
                if started or index == len(models) - 1:
                    raise

    async def _stream_model(self, payload: dict[str, Any]) -> AsyncIterator[str]:
        body = {**payload, "stream": True}
        last = ""
        for key in self._keys():
            started = False
            try:
                async with client().stream(
                    "POST", f"{BASE_URL}/chat/completions", json=body, headers={"Authorization": f"Bearer {key}"}
                ) as response:
                    if response.status_code != 200:
                        await response.aread()
                        self._penalize(key, response)
                        if response.status_code == 413 and "Request too large" in response.text:
                            raise TooLarge(response.text[:200])
                        if response.status_code in RETRYABLE:
                            last = f"{response.status_code} {response.text[:200]}"
                            continue
                        logger.warning("Groq chat %s: %s", response.status_code, response.text[:300])
                        raise ProviderUnavailable(f"groq chat {response.status_code}")
                    async for delta in _deltas(response):
                        started = True
                        yield delta
                    if started:
                        return
                    self._penalize(key, None)
            except (httpx.TransportError, httpx.TimeoutException) as error:
                self._penalize(key, None)
                if started:
                    raise ProviderUnavailable("groq chat stream interrupted") from error
        logger.warning("Groq chat exhausted keys, last: %s", last)
        raise ProviderUnavailable("groq chat exhausted keys")

    async def complete(self, payload: dict[str, Any]) -> str:
        return "".join([delta async for delta in self.stream_chat(payload)])

    async def complete_structured(self, payload: dict[str, Any]) -> str:
        for key in self._keys():
            response = None
            try:
                response = await client().post(
                    f"{BASE_URL}/chat/completions",
                    json={**payload, "stream": False},
                    headers={"Authorization": f"Bearer {key}"},
                )
                if response.status_code == 200:
                    result = response.json()["choices"][0]["message"].get("content")
                    if isinstance(result, str) and result:
                        return result
                elif "json_validate_failed" in response.text and "response_format" in payload:
                    payload = {name: value for name, value in payload.items() if name != "response_format"}
                    continue
                elif response.status_code not in RETRYABLE:
                    logger.warning("Groq structured %s: %s", response.status_code, response.text[:200])
                    break
            except (httpx.TransportError, ValueError, KeyError, IndexError):
                pass
            self._penalize(key, response)
        raise ProviderUnavailable("groq structured response unavailable")

    async def transcribe(self, audio: bytes, filename: str, mime: str, model: str, language: str) -> str:
        data = {"model": model, "response_format": "json", "temperature": "0"}
        if language and language != "unknown":
            data["language"] = language.split("-")[0]
        for key in self._keys():
            try:
                response = await client().post(
                    f"{BASE_URL}/audio/transcriptions",
                    data=data,
                    files={"file": (filename, audio, mime)},
                    headers={"Authorization": f"Bearer {key}"},
                    timeout=8.0,
                )
            except (httpx.TransportError, httpx.TimeoutException):
                self._penalize(key, None)
                continue
            if response.status_code == 200:
                return str(response.json().get("text", "")).strip()
            self._penalize(key, response)
        raise ProviderUnavailable("groq transcription failed")


async def _deltas(response: httpx.Response) -> AsyncIterator[str]:
    async for line in response.aiter_lines():
        if not line.startswith("data: "):
            continue
        data = line[6:]
        if data == "[DONE]":
            return
        chunk = orjson.loads(data)
        choices = chunk.get("choices") or []
        content = (choices[0].get("delta") or {}).get("content") if choices else None
        if content:
            yield content
