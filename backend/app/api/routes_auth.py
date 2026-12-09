import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Annotated

from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

from app.api.deps import ContainerDep, UserDep
from app.api.security import AuthError, issue_session, normalize_phone, read_session, verify_firebase
from app.services import users
from app.services.container import Container
from app.voice.languages import LANGUAGES

router = APIRouter(prefix="/v1", tags=["auth"])
ANDROID_SIGN_INS = "android_sign_ins"
SIGN_IN_VALUE = r"^[A-Za-z0-9_-]{43}$"


class DemoLogin(BaseModel):
    phone: str = Field(max_length=20)
    code: str = Field(max_length=8)


class FirebaseLogin(BaseModel):
    id_token: str = Field(max_length=8000)


class AndroidChallenge(BaseModel):
    challenge: str = Field(pattern=r"^[a-f0-9]{64}$")


class AndroidSignIn(FirebaseLogin, AndroidChallenge):
    pass


class AndroidRedeem(BaseModel):
    code: str = Field(pattern=SIGN_IN_VALUE)
    verifier: str = Field(pattern=SIGN_IN_VALUE)


def _android_cipher(secret: str) -> Fernet:
    key = hmac.digest(secret.encode(), b"sakhi/phone-handoff/v1", "sha256")
    return Fernet(base64.urlsafe_b64encode(key))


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
        **(
            {
                "vapi_enabled": True,
                **({"vapi_public_key": s.vapi_public_key} if s.vapi_public_key and not s.vapi_can_sign else {}),
                "vapi_assistant_id": s.vapi_assistant_id,
                "vapi_phone_number": s.vapi_phone_number or None,
            }
            if s.vapi_ready
            else {}
        ),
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
    return await _session(c, await _verified_phone(c, body.id_token))


@router.post("/auth/android/authorize")
async def android_authorize(body: AndroidSignIn, c: ContainerDep) -> dict[str, str]:
    phone = await _verified_phone(c, body.id_token)
    return await _android_code(c, body.challenge, {"phone": phone})


@router.post("/auth/android/authorize-session")
async def android_authorize_session(
    body: AndroidChallenge,
    c: ContainerDep,
    user: UserDep,
    authorization: Annotated[str, Header()],
) -> dict[str, str]:
    try:
        claims = read_session(authorization.removeprefix("Bearer ").strip(), c.settings.session_secret)
        expiry = int(claims["exp"])
    except (AuthError, KeyError, ValueError, TypeError) as error:
        raise HTTPException(401, "Sign in required") from error
    return await _android_code(c, body.challenge, {"user_id": user["id"], "session_expiry": expiry})


async def _android_code(c: ContainerDep, challenge: str, proof: dict[str, object]) -> dict[str, str]:
    code = secrets.token_urlsafe(32)
    await c.store.put(
        ANDROID_SIGN_INS,
        {
            "id": hashlib.sha256(code.encode()).hexdigest(),
            "challenge": challenge,
            "proof": _android_cipher(c.settings.session_secret).encrypt(json.dumps(proof).encode()).decode(),
            "expires": int(time.time()) + 180,
        },
    )
    return {"code": code}


@router.post("/auth/android/redeem")
async def android_redeem(body: AndroidRedeem, c: ContainerDep) -> dict[str, object]:
    code_id = hashlib.sha256(body.code.encode()).hexdigest()
    record = await c.store.get(ANDROID_SIGN_INS, code_id)
    challenge = hashlib.sha256(body.verifier.encode()).hexdigest()
    if not record or record["expires"] <= time.time() or not secrets.compare_digest(record["challenge"], challenge):
        raise HTTPException(401, "Android sign-in expired. Start again in Sakhi.")
    try:
        proof = json.loads(_android_cipher(c.settings.session_secret).decrypt(record["proof"].encode(), ttl=180))
    except InvalidToken as error:
        raise HTTPException(401, "Android sign-in expired. Start again in Sakhi.") from error
    if "user_id" in proof:
        user = await c.store.get("users", proof["user_id"])
        expiry = proof["session_expiry"]
        if not user or expiry <= time.time():
            raise HTTPException(401, "Sign in required")
        token = issue_session(user["id"], user["role"], c.settings.session_secret, expires=expiry)
        session = {"token": token, "user": users.public(user)}
    else:
        session = await _session(c, proof["phone"])
    consumed = {"id": code_id, "challenge": "", "expires": 0}
    if not await c.store.replace_if_current(ANDROID_SIGN_INS, record, consumed):
        raise HTTPException(401, "Android sign-in expired. Start again in Sakhi.")
    return session


async def _verified_phone(c: Container, token: str) -> str:
    if not c.settings.firebase_enabled:
        raise HTTPException(503, "Phone OTP key not set")
    try:
        return await verify_firebase(token, c.settings.firebase_project_id)
    except AuthError as error:
        raise HTTPException(401, str(error)) from error


def _phone(raw: str) -> str:
    try:
        return normalize_phone(raw)
    except AuthError as error:
        raise HTTPException(422, str(error)) from error


async def _session(c: Container, phone: str) -> dict[str, object]:
    role = "coordinator" if phone in c.settings.coordinators else "asha" if phone in c.settings.ashas else "patient"
    user = await users.ensure(c.store, phone, role)
    return {"token": issue_session(user["id"], role, c.settings.session_secret), "user": users.public(user)}
