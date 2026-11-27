def test_config_reports_voice_and_languages(api):
    body = api.client.get("/v1/config").json()
    assert body["voice"] == {"stt": True, "tts": True, "assistant": True}
    assert body["firebase"] is None and body["demo_login"] is True and body["demo_phones"] == []
    assert any(lang["code"] == "ta-IN" for lang in body["languages"])


def test_demo_login_rejects_wrong_code(api):
    response = api.client.post("/v1/auth/demo", json={"phone": "9876543210", "code": "000000"})
    assert response.status_code == 401


def test_demo_login_rejects_bad_phone(api):
    response = api.client.post("/v1/auth/demo", json={"phone": "12", "code": "123456"})
    assert response.status_code == 422


def test_coordinator_role_from_config(api):
    patient = api.login("9876543210")
    coordinator = api.login("9000000001")
    assert api.client.get("/v1/coordinator/tasks", headers=patient).status_code == 403
    assert api.client.get("/v1/coordinator/tasks", headers=coordinator).status_code == 200


def test_protected_routes_need_session(api):
    assert api.client.get("/v1/home").status_code == 401
    assert api.client.get("/v1/home", headers={"Authorization": "Bearer junk"}).status_code == 401


def test_firebase_login_reports_key_not_set(api):
    response = api.client.post("/v1/auth/firebase", json={"id_token": "x"})
    assert response.status_code == 503


def test_demo_login_restricted_to_listed_numbers(api):
    api.c.settings.demo_phones = "+919000000002"
    assert api.client.post("/v1/auth/demo", json={"phone": "9876543210", "code": "123456"}).status_code == 403
    assert api.client.post("/v1/auth/demo", json={"phone": "9000000002", "code": "123456"}).status_code == 200


def test_profile_city_is_normalized(api):
    headers = api.login()
    assert api.client.patch("/v1/me", json={"city": "नागपुर"}, headers=headers).json()["city"] == "Nagpur"
