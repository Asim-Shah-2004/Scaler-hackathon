from collections.abc import AsyncIterator
from typing import Annotated

import orjson
from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.agent.turn import Turn, TurnInput
from app.api.deps import ContainerDep, UserDep
from app.voice.languages import resolve

router = APIRouter(prefix="/v1/voice", tags=["voice"])

MAX_AUDIO = 6 * 1024 * 1024


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=600)
    language: str = "hi-IN"


@router.post("/turn")
async def turn(
    user: UserDep,
    c: ContainerDep,
    language: Annotated[str, Form()] = "",
    text: Annotated[str | None, Form()] = None,
    audio: Annotated[UploadFile | None, File()] = None,
) -> StreamingResponse:
    payload = await audio.read(MAX_AUDIO + 1) if audio else None
    if payload is not None and len(payload) > MAX_AUDIO:
        raise HTTPException(413, "Recording too long")
    if payload is None and not (text and text.strip()):
        raise HTTPException(422, "Send audio or text")
    data = TurnInput(
        user=user,
        language=resolve(language or user.get("language")).code,
        text=text if payload is None else None,
        audio=payload,
        mime=(audio.content_type if audio else None) or "audio/webm",
    )
    return StreamingResponse(
        _ndjson(Turn(c, data).run()),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


@router.post("/speak")
async def speak(body: SpeakRequest, _: UserDep, c: ContainerDep) -> Response:
    if not c.tts.configured:
        raise HTTPException(503, "Voice key not set (SARVAM_API_KEY)")
    audio = await c.tts.speak(body.text, resolve(body.language).code)
    if not audio:
        raise HTTPException(503, "Voice is busy, please retry")
    return Response(audio, media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=86400"})


async def _ndjson(events: AsyncIterator[dict[str, object]]) -> AsyncIterator[bytes]:
    async for event in events:
        yield orjson.dumps(event) + b"\n"
