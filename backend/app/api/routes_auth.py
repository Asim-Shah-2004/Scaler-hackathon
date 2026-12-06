from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.api.deps import ContainerDep
from app.api.security import AuthError, issue_session, normalize_phone, verify_firebase
from app.services import users
from app.services.container import Container
from app.voice.languages import LANGUAGES

router = APIRouter(prefix="/v1", tags=["auth"])


class DemoLogin(BaseModel):
    phone: str = Field(max_length=20)
    code: str = Field(max_length=8)


class FirebaseLogin(BaseModel):
    id_token: str = Field(max_length=8000)


@router.get("/config")
async def config(c: ContainerDep) -> dict[str, object]:
    s = c.settings
    firebase = (
        {
            "apiKey": s.firebase_api_key,
            "authDomain": s.firebase_auth_domain,
            "projectId": s.firebase_project_id,
            "appId": s.firebase_app_id,
        }
        if s.firebase_enabled
        else None
    )
    return {
        **({"maps_browser_key": s.google_maps_browser_key} if s.google_maps_browser_key else {}),
        "firebase": firebase,
        "demo_login": s.demo_login,
        "demo_phones": sorted(s.demo_numbers),
        "voice": {
            "stt": c.stt.configured,
            "tts": c.tts.configured,
            "assistant": c.groq.configured,
            **({"realtime": True} if c.settings.speech_realtime and c.settings.sarvam_api_key else {}),
        },
        "languages": [{"code": lang.code, "name": lang.name, "native": lang.native} for lang in LANGUAGES.values()],
    }


@router.post("/auth/demo")
async def demo_login(body: DemoLogin, c: ContainerDep) -> dict[str, object]:
    if not c.settings.demo_login:
        raise HTTPException(403, "Demo sign-in is disabled")
    phone = _phone(body.phone)
    if c.settings.demo_numbers and phone not in c.settings.demo_numbers:
        raise HTTPException(403, "Use the SMS code for this number")
    if body.code.strip() != c.settings.demo_otp:
        raise HTTPException(401, "Incorrect code")
    return await _session(c, phone)


@router.post("/auth/firebase")
async def firebase_login(body: FirebaseLogin, c: ContainerDep) -> dict[str, object]:
    if not c.settings.firebase_enabled:
        raise HTTPException(503, "Phone OTP key not set")
    try:
        phone = await verify_firebase(body.id_token, c.settings.firebase_project_id)
    except AuthError as error:
        raise HTTPException(401, str(error)) from error
    return await _session(c, phone)


def _phone(raw: str) -> str:
    try:
        return normalize_phone(raw)
    except AuthError as error:
        raise HTTPException(422, str(error)) from error


async def _session(c: Container, phone: str) -> dict[str, object]:
    role = "coordinator" if phone in c.settings.coordinators else "asha" if phone in c.settings.ashas else "patient"
    user = await users.ensure(c.store, phone, role)
    return {"token": issue_session(user["id"], role, c.settings.session_secret), "user": users.public(user)}
