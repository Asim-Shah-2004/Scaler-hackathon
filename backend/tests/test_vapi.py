import jwt

from app.api import routes_vapi

SECRET = "local-synthetic-vapi-signature-for-tests"
ID = "local-assistant"


def configure(api, monkeypatch):
    for key, value in {
        "vapi_enabled": True,
        "vapi_server_secret": SECRET,
        "vapi_public_key": "local-public",
        "vapi_assistant_id": ID,
    }.items():
        monkeypatch.setattr(api.c.settings, key, value)
    routes_vapi.STARTS._buckets.clear()
    return {"x-vapi-secret": SECRET}


def call(api, session, call_id="test-call"):
    grant = api.client.post("/v1/vapi/grant", headers=session).json()["grant"]
    return {
        "id": call_id,
        "assistantId": ID,
        "type": "webCall",
        "assistantOverrides": {"variableValues": {"grant": grant}},
    }


def post(api, headers, message_type, call, **extra):
    return api.client.post(
        "/v1/vapi/webhook",
        headers=headers,
        json={
            "message": {"type": message_type, "call": call, **extra},
        },
    )


def tool(api, headers, linked, name, args, utterance):
    return post(
        api,
        headers,
        "tool-calls",
        linked,
        toolCallList=[{"id": "tool-1", "function": {"name": name, "arguments": args}}],
        artifact={"messages": [{"role": "user", "message": utterance}]},
    ).json()["results"][0]["result"]


def test_rejects_bad_secret_and_hides_disabled_config(api, monkeypatch):
    assert "vapi_public_key" not in api.client.get("/v1/config").json()
    configure(api, monkeypatch)
    assert post(api, {"x-vapi-secret": "wrong"}, "assistant-request", {}).status_code == 401
    assert api.client.get("/v1/config").json()["vapi_assistant_id"] == ID


def test_returns_assistant_variables_without_using_caller_id_for_account_access(api, monkeypatch):
    headers = configure(api, monkeypatch)
    phone = {"id": "p", "type": "inboundPhoneCall", "customer": {"number": "+919876543210"}}
    response = post(api, headers, "assistant-request", phone).json()
    assert response["assistantId"] == ID
    assert response["assistantOverrides"]["variableValues"]["name"] == "there"
    assert "sign in" in tool(api, headers, phone, "set_reminder", {}, "set a reminder")


def test_reminder_requires_explicit_confirmed_turn_and_report_is_idempotent(api, monkeypatch):
    headers, session = configure(api, monkeypatch), api.login()
    linked = call(api, session)
    other = {**linked, "id": "other-call"}
    assert "exact change" in tool(api, headers, linked, "confirm_change", {}, "maybe")
    assert "confirm_change" in tool(
        api,
        headers,
        linked,
        "set_reminder",
        {"title": "Iron tablets", "time": "21:00", "days": 7, "agreed": True},
        "remind me to take iron tablets at nine",
    )
    assert not api.client.get("/v1/home", headers=session).json()["reminders"]
    assert "sign in" in tool(api, headers, other, "confirm_change", {}, "yes")
    assert "Saved" in tool(api, headers, linked, "confirm_change", {}, "yes please")
    assert "waiting" in tool(api, headers, linked, "confirm_change", {}, "yes please")
    for _ in range(2):
        assert post(api, headers, "end-of-call-report", linked).status_code == 200
    home = api.client.get("/v1/home", headers=session).json()
    assert len(home["reminders"]) == 1
    assert home["reminders"][0]["times"] == ["21:00"]
    assert sum(event["kind"] == "call" for event in home["timeline"]) == 1


def test_male_profiles_and_emergency(api, monkeypatch):
    headers, session = configure(api, monkeypatch), api.login()
    api.client.patch("/v1/me", headers=session, json={"gender": "male"})
    linked = call(api, session)
    assert "unavailable" in tool(api, headers, linked, "log_period", {}, "log my period")
    assert "112" in tool(api, headers, linked, "ask_sakhi", {}, "I am bleeding heavily and feel faint")


def test_concern_reaches_coordinator_only_after_confirmation(api, monkeypatch):
    headers, patient = configure(api, monkeypatch), api.login()
    linked = call(api, patient)
    coordinator = api.login("9000000001")
    complaint = "Headache for three days"
    assert "confirm_change" in tool(api, headers, linked, "log_concern", {"summary": complaint}, complaint)
    assert not api.client.get("/v1/coordinator/tasks", headers=coordinator).json()["tasks"]
    assert "Saved" in tool(api, headers, linked, "confirm_change", {}, "yes")
    tasks = api.client.get("/v1/coordinator/tasks", headers=coordinator).json()["tasks"]
    assert len(tasks) == 1
    assert tasks[0]["title"] == complaint


def test_guest_clinic_lookup_points_to_live_directory_and_benefits_require_login(api, monkeypatch):
    headers = configure(api, monkeypatch)
    guest = {"id": "guest", "type": "inboundPhoneCall"}
    request = {"city": "Nagpur", "specialty": "gynaecologist"}
    assert "Find Clinics" in tool(api, headers, guest, "find_clinic", request, "Find a gynaecologist in Nagpur")
    assert "sign in" in tool(api, headers, guest, "my_benefits", {}, "What government help can I get?")
    linked = call(api, api.login())
    assert "scheme" in tool(api, headers, linked, "my_benefits", {}, "What government help can I get?").lower()


def test_guest_release_uses_restricted_vendor_token_and_sends_no_patient_grant(api, monkeypatch):
    configure(api, monkeypatch)
    private_key = "synthetic-vapi-private-key-for-test-only"
    origin = "https://app.example.com"
    monkeypatch.setattr(api.c.settings, "vapi_public_key", "")
    monkeypatch.setattr(api.c.settings, "vapi_api_key", private_key)
    monkeypatch.setattr(api.c.settings, "vapi_org_id", "vapi-org")
    monkeypatch.setattr(api.c.settings, "vapi_web_origins", origin)
    monkeypatch.setattr(api.c.settings, "vapi_guest_only", True)
    config = api.client.get("/v1/config").json()
    assert config["vapi_enabled"] and "vapi_public_key" not in config
    assert api.client.post("/v1/vapi/grant").status_code == 401
    grant = api.client.post("/v1/vapi/grant", headers=api.login()).json()
    assert grant["grant"] == ""
    claims = jwt.decode(grant["vapi_token"], private_key, algorithms=["HS256"])
    assert claims["orgId"] == "vapi-org"
    assert claims["token"] == {
        "tag": "public",
        "restrictions": {"allowedOrigins": [origin], "allowedAssistantIds": [ID]},
    }
