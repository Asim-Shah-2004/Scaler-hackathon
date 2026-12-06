from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.api.deps import AshaDep, ContainerDep
from app.providers.errors import ProviderUnavailable
from app.services import asha
from app.voice.languages import resolve

router = APIRouter(prefix="/v1/asha", tags=["asha"])

MAX_AUDIO = 6 * 1024 * 1024


@router.post("/visits")
async def record(
    worker: AshaDep,
    c: ContainerDep,
    text: Annotated[str | None, Form(max_length=1500)] = None,
    language: Annotated[str, Form()] = "",
    audio: Annotated[UploadFile | None, File()] = None,
) -> dict:
    lang = resolve(language or worker.get("language"))
    if not c.groq.configured:
        raise HTTPException(503, "AI key not set (GROQ_API_KEYS)")
    said = (text or "").strip()
    try:
        if audio:
            data = await audio.read(MAX_AUDIO + 1)
            if len(data) > MAX_AUDIO:
                raise HTTPException(413, "Recording too long")
            said = (await c.stt.transcribe(data, audio.content_type or "audio/webm", lang.code)).text
        if not said:
            raise HTTPException(422, "Describe the visit")
        return await asha.record_visit(c.groq, c.settings.llm_model, c.store, worker, said, lang)
    except ProviderUnavailable as error:
        raise HTTPException(503, "The visit could not be processed. Review your draft and try again.") from error


@router.get("/visits")
async def visits(worker: AshaDep, c: ContainerDep) -> list[dict]:
    found = await c.store.find("asha_visits", user_id=worker["id"], limit=50)
    return sorted(found, key=lambda visit: visit.get("created_at", ""), reverse=True)
