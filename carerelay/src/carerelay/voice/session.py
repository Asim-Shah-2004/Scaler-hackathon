from typing import Protocol

from pydantic import BaseModel, Field


class VoiceFrame(BaseModel):
    kind: str
    payload: dict[str, object] = Field(default_factory=dict)
    epoch: int = 0


class VoiceProvider(Protocol):
    mode: str

    async def transcribe(self, frames: bytes, language: str = "hi") -> VoiceFrame: ...

    async def synthesize(self, text: str, language: str = "hi") -> bytes: ...
