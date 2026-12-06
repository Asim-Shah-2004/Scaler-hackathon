from collections.abc import AsyncIterator
from typing import Any

from app.config import Settings
from app.providers.keypool import KeyPool
from app.services.container import Container
from app.store.sqlite import SqliteStore
from app.voice.stt import Transcript


class FakeGroq:
    def __init__(self, replies: list[str]) -> None:
        self.replies = replies
        self.pool = KeyPool(["fake"])
        self.payloads: list[dict[str, Any]] = []

    @property
    def configured(self) -> bool:
        return True

    async def stream_chat(self, payload: dict[str, Any]) -> AsyncIterator[str]:
        self.payloads.append(payload)
        reply = self.replies.pop(0)
        for index in range(0, len(reply), 7):
            yield reply[index : index + 7]

    async def complete(self, payload: dict[str, Any]) -> str:
        return "".join([delta async for delta in self.stream_chat(payload)])

    async def complete_structured(self, payload: dict[str, Any]) -> str:
        return await self.complete(payload)


class FakeStt:
    configured = True

    def __init__(self, text: str = "मुझे बहुत दर्द है") -> None:
        self.text = text

    async def transcribe(self, audio: bytes, mime: str, language: str) -> Transcript:
        return Transcript(self.text, "fake")


class FakeTts:
    configured = True

    async def speak(self, text: str, language: str) -> bytes:
        return b"ID3" + text.encode()[:8]


def container(replies: list[str] | None = None) -> Container:
    settings = Settings(_env_file=None, sqlite_path=":memory:", coordinator_phones="+919000000001")
    return Container(
        settings=settings,
        store=SqliteStore(":memory:"),
        groq=FakeGroq(replies or []),
        stt=FakeStt(),
        tts=FakeTts(),
    )


def reply(speech: str, *actions: dict[str, Any]) -> str:
    import json

    return json.dumps({"actions": list(actions)}, ensure_ascii=False) + "\n###\n" + speech
