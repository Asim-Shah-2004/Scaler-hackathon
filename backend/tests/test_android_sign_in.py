import hashlib
import secrets
from concurrent.futures import ThreadPoolExecutor

from fastapi import HTTPException

from app.api import routes_auth
from app.api.security import read_session


def test_android_sign_in_binds_verified_account_to_requesting_app(api, monkeypatch):
    async def verify_phone(container, token):
        if token != "verified-test-token":
            raise HTTPException(401, "Sign-in could not be verified")
        return "+919876543210"

    monkeypatch.setattr(routes_auth, "_verified_phone", verify_phone)
    verifier = secrets.token_urlsafe(32)
    challenge = hashlib.sha256(verifier.encode()).hexdigest()
    request = {"id_token": "verified-test-token", "challenge": challenge}
    assert api.client.post("/v1/auth/android/authorize", json={**request, "id_token": "invalid"}).status_code == 401
    response = api.client.post("/v1/auth/android/authorize", json=request)
    assert response.status_code == 200
    code = response.json()["code"]
    redemption = {"code": code, "verifier": verifier}
    assert (
        api.client.post(
            "/v1/auth/android/redeem", json={**redemption, "verifier": secrets.token_urlsafe(32)}
        ).status_code
        == 401
    )

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: api.client.post("/v1/auth/android/redeem", json=redemption), range(2)))
    assert sorted(result.status_code for result in results) == [200, 401]
    session = next(result.json() for result in results if result.status_code == 200)
    profile = api.client.get("/v1/me", headers={"Authorization": f"Bearer {session['token']}"})
    assert profile.status_code == 200
    assert profile.json()["id"] == session["user"]["id"]
    assert api.client.post("/v1/auth/android/redeem", json=redemption).status_code == 401


def test_android_sign_in_rejects_expired_code(api, monkeypatch):
    async def verify_phone(container, token):
        return "+919876543210"

    monkeypatch.setattr(routes_auth, "_verified_phone", verify_phone)
    verifier = secrets.token_urlsafe(32)
    challenge = hashlib.sha256(verifier.encode()).hexdigest()
    response = api.client.post("/v1/auth/android/authorize", json={"id_token": "fixture", "challenge": challenge})
    code = response.json()["code"]
    code_id = hashlib.sha256(code.encode()).hexdigest()
    record = api.client.portal.call(api.c.store.get, routes_auth.ANDROID_SIGN_INS, code_id)
    api.client.portal.call(api.c.store.put, routes_auth.ANDROID_SIGN_INS, {**record, "expires": 0})
    assert api.client.post("/v1/auth/android/redeem", json={"code": code, "verifier": verifier}).status_code == 401


def test_android_sign_in_can_transfer_a_current_browser_session(api):
    headers = api.login()
    verifier = secrets.token_urlsafe(32)
    challenge = hashlib.sha256(verifier.encode()).hexdigest()
    endpoint = "/v1/auth/android/authorize-session"
    assert api.client.post(endpoint, json={"challenge": challenge}).status_code == 401
    code = api.client.post(endpoint, json={"challenge": challenge}, headers=headers).json()["code"]
    response = api.client.post("/v1/auth/android/redeem", json={"code": code, "verifier": verifier})
    assert response.status_code == 200
    secret = api.c.settings.session_secret
    original = read_session(headers["Authorization"].removeprefix("Bearer "), secret)
    android = read_session(response.json()["token"], secret)
    assert android["sub"] == original["sub"]
    assert android["exp"] <= original["exp"]
