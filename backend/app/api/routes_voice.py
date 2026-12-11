from collections.abc import AsyncIterator
from contextlib import suppress
from datetime import date
from typing import Annotated, Literal

import orjson
from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, ValidationError

from app.agent import prompt
from app.agent.actions import AnatomyModel, BodyRegion, CyclePanel, DocumentDraft, LessonTopic, WorkspacePanel
from app.agent.turn import Turn, TurnInput
from app.api.deps import ContainerDep, VoiceUserDep
from app.providers.errors import ProviderUnavailable
from app.services import home, memory, vision
from app.voice.greetings import greeting
from app.voice.languages import resolve

router = APIRouter(prefix="/v1/voice", tags=["voice"])

MAX_AUDIO = 6 * 1024 * 1024
MAX_IMAGE = 3 * 1024 * 1024


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=600)
    language: str = "en-IN"


class ProviderSearchContext(BaseModel):
    directory: Literal["doctor", "clinic"]
    state: Literal["searching", "ready", "error"]
    city: str = Field("", max_length=75)
    count: int = Field(0, ge=0, le=20)
    names: list[Annotated[str, Field(max_length=140)]] = Field(default_factory=list, max_length=5)


@router.post("/turn")
async def turn(
    user: VoiceUserDep,
    c: ContainerDep,
    language: Annotated[str, Form()] = "",
    text: Annotated[str | None, Form()] = None,
    speak: Annotated[bool, Form()] = True,
    screen: Annotated[str, Form(max_length=20)] = "home",
    underlying_screen: Annotated[str | None, Form(max_length=20)] = None,
    body_region: Annotated[BodyRegion | None, Form()] = None,
    workspace_panel: Annotated[WorkspacePanel | None, Form()] = None,
    anatomy_topic: Annotated[LessonTopic | None, Form()] = None,
    anatomy_model: Annotated[AnatomyModel | None, Form()] = None,
    cycle_panel: Annotated[CyclePanel | None, Form()] = None,
    cycle_day: Annotated[date | None, Form()] = None,
    cycle_editing: Annotated[bool, Form()] = False,
    touring: Annotated[bool, Form()] = False,
    tour_step: Annotated[int | None, Form(ge=1, le=30)] = None,
    tour_total: Annotated[int | None, Form(ge=1, le=30)] = None,
    tour_feature: Annotated[str | None, Form(max_length=40, pattern=r"^feature-[a-z]+$")] = None,
    voice_setup: Annotated[bool, Form()] = False,
    provider_search: Annotated[str | None, Form(max_length=1800)] = None,
    audio: Annotated[UploadFile | None, File()] = None,
    document_draft: Annotated[str | None, Form(max_length=48000)] = None,
    visible: Annotated[str | None, Form(max_length=160)] = None,
    glance: Annotated[str | None, Form(max_length=20)] = None,
) -> StreamingResponse:
    payload = await audio.read(MAX_AUDIO + 1) if audio else None
    if payload is not None and len(payload) > MAX_AUDIO:
        raise HTTPException(413, "Recording too long")
    if payload is None and not (text and text.strip()):
        raise HTTPException(422, "Send audio or text")
    search = None
    if provider_search:
        with suppress(ValidationError):
            search = ProviderSearchContext.model_validate_json(provider_search).model_dump()
    draft = None
    if document_draft:
        with suppress(ValidationError):
            draft = DocumentDraft.model_validate_json(document_draft)
    data = TurnInput(
        user=user,
        document_draft=draft,
        language=resolve(language or user.get("language")).code,
        text=text if payload is None else None,
        audio=payload,
        mime=(audio.content_type if audio else None) or "audio/webm",
        speak=speak,
        screen=screen,
        underlying_screen=underlying_screen,
        body_region=body_region,
        workspace_panel=workspace_panel,
        anatomy_topic=anatomy_topic,
        anatomy_model=anatomy_model,
        cycle_panel=cycle_panel,
        cycle_day=cycle_day.isoformat() if cycle_day else None,
        cycle_editing=cycle_editing,
        touring=touring,
        tour_step=tour_step,
        tour_total=tour_total,
        tour_feature=tour_feature,
        voice_setup=voice_setup and screen == "voice",
        provider_search=search,
        visible=visible,
        glance=glance,
    )
    return StreamingResponse(
        _ndjson(Turn(c, data).run()),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


@router.post("/speak")
async def speak(body: SpeakRequest, _: VoiceUserDep, c: ContainerDep) -> Response:
    if not c.tts.configured:
        raise HTTPException(503, "Voice key not set (SARVAM_API_KEY)")
    audio = await c.tts.speak(body.text, resolve(body.language).code)
    if not audio:
        raise HTTPException(503, "Audio playback is unavailable. You can read the reply on screen.")
    return Response(audio, media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=86400"})


@router.post("/photo")
async def photo(
    user: VoiceUserDep,
    c: ContainerDep,
    image: Annotated[UploadFile, File()],
    language: Annotated[str, Form()] = "",
    preview: Annotated[bool, Form()] = False,
    question: Annotated[str, Form(max_length=500)] = "",
) -> dict:
    data = await image.read(MAX_IMAGE + 1)
    if len(data) > MAX_IMAGE:
        raise HTTPException(413, "Photo too large")
    mime = (image.content_type or "image/jpeg").split(";")[0]
    if not data:
        raise HTTPException(422, "Choose a non-empty photo")
    headers = {
        "image/jpeg": b"\xff\xd8\xff",
        "image/png": b"\x89PNG\r\n\x1a\n",
        "image/gif": b"GIF8",
    }
    webp = mime == "image/webp" and data.startswith(b"RIFF") and data[8:12] == b"WEBP"
    if not webp and (mime not in headers or not data.startswith(headers[mime])):
        raise HTTPException(415, "Choose a JPEG, PNG, GIF, or WebP photo")
    if not c.groq.configured:
        raise HTTPException(503, "AI key not set (GROQ_API_KEYS)")
    lang = resolve(language or user.get("language"))
    try:
        return await vision.read_photo(
            c.groq, c.settings.vision_model, c.store, user, data, mime, lang, preview=preview, question=question
        )
    except ProviderUnavailable as error:
        raise HTTPException(503, "Could not read the photo, please retry") from error


@router.get("/opener")
async def opener(user: VoiceUserDep, c: ContainerDep, language: str = "") -> dict[str, str | None]:
    lang = resolve(language or user.get("language"))
    if not c.groq.configured:
        return {"text": None}
    found = await memory.facts(c.store, user, await home.snapshot(c.store, user))
    if not found:
        return {"text": None}
    prompt_text = memory.OPENER.format(
        language=lang.name, style=lang.style, name=user.get("name") or "her", items=orjson.dumps(found[:2]).decode()
    )
    payload = {
        "model": c.settings.llm_model,
        "messages": [{"role": "user", "content": prompt_text}],
        "temperature": 0.5,
        "max_completion_tokens": 300,
        **prompt.model_options(c.settings.llm_model),
    }
    try:
        text = (await c.groq.complete(payload)).strip().strip('"')
    except ProviderUnavailable:
        return {"text": None}
    if text:
        await memory.remember_opener(c.store, user, text)
    return {"text": text or None}


@router.get("/greeting")
async def greet(c: ContainerDep, language: str = "en-IN", first: bool = False) -> Response:
    code = resolve(language).code
    audio = await c.tts.speak(greeting(code, first), code)
    if not audio:
        raise HTTPException(503, "Voice key not set (SARVAM_API_KEY)")
    return Response(audio, media_type="audio/mpeg", headers={"Cache-Control": "public, max-age=86400"})


@router.get("/greeting/text")
async def greet_text(language: str = "en-IN", first: bool = False) -> dict[str, str]:
    code = resolve(language).code
    return {"language": code, "text": greeting(code, first)}


@router.post("/transcribe")
async def transcribe(
    user: VoiceUserDep, c: ContainerDep, audio: Annotated[UploadFile, File()], language: Annotated[str, Form()] = ""
) -> dict[str, str]:
    payload = await audio.read(MAX_AUDIO + 1)
    if len(payload) > MAX_AUDIO:
        raise HTTPException(413, "Recording too long")
    if not c.stt.configured:
        raise HTTPException(503, "Speech key not set (SARVAM_API_KEY or GROQ_API_KEYS)")
    try:
        result = await c.stt.transcribe(
            payload, audio.content_type or "audio/webm", resolve(language or user.get("language")).code
        )
    except ProviderUnavailable as error:
        raise HTTPException(503, "Could not transcribe, please retry") from error
    return {"text": result.text}


async def _ndjson(events: AsyncIterator[dict[str, object]]) -> AsyncIterator[bytes]:
    async for event in events:
        yield orjson.dumps(event) + b"\n"
