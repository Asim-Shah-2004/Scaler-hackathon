import time
from datetime import timedelta

import httpx

from app.api import routes_vapi
from app.core.clock import now, today
from app.services import clinic_call

PHONE = "+919000000002"
SID = "local-clinic-assistant"
SECRET = "synthetic-clinic-webhook-secret-for-tests"


def configure(api, monkeypatch):
    for key, value in {
        "vapi_enabled": True,
        "vapi_api_key": "local-synthetic-key",
        "vapi_server_secret": SECRET,
        "vapi_outbound_number_id": "local-outbound",
        "vapi_booking_assistant_id": SID,
        "demo_clinic_phone": "+919000000099",
        "demo_phones": "+919000000001,+919000000002",
    }.items():
        monkeypatch.setattr(api.c.settings, key, value)
    monkeypatch.setattr(clinic_call, "get_settings", lambda: api.c.settings)
    routes_vapi.STARTS._buckets.clear()
    return {"x-vapi-secret": SECRET}


def schedule(api, monkeypatch, patient, expected_phone=None):
    payloads = []

    class Provider:
        async def post(self, url, **kwargs):
            payloads.append(kwargs["json"])
            return httpx.Response(201, request=httpx.Request("POST", url), json={"id": "synthetic-call"})

    monkeypatch.setattr(clinic_call.http, "client", lambda: Provider())
    day = (today() + timedelta(days=1)).isoformat()
    card = api.propose(
        patient,
        {
            "type": "book_appointment",
            "specialty": "gynaecology",
            "preferred_date": day,
            "reason": "Headache. My number is 1234567890 and my private word is rose.",
            "agreed": True,
            "female_doctor": True,
        },
    )
    assert card["result"]["clinic_request"]
    booking = None
    for _ in range(60):
        home = api.client.get("/v1/home", headers=patient).json()
        visit = home["appointments"][0]
        booking = visit.get("clinic_booking_id")
        if booking and payloads:
            break
        time.sleep(0.01)
    assert visit["status"] == "pending_clinic" and not home["reminders"]
    assert payloads[0]["customer"]["number"] == (expected_phone or api.c.settings.demo_clinic_phone)
    values = payloads[0]["assistantOverrides"]["variableValues"]
    assert set(values) == {
        "patient_first_name",
        "age",
        "pregnancy_week",
        "concern",
        "specialty",
        "visit_mode",
        "preferred_window",
        "language",
        "female_doctor",
        "booking_id",
    }
    assert values["concern"] == "headache" and values["female_doctor"] == "yes"
    assert payloads[0]["metadata"]["booking_id"] == booking
    call = {
        "id": "synthetic-call",
        "assistantId": SID,
        "type": "outboundPhoneCall",
        "metadata": {"booking_id": booking},
    }
    return call, visit, day


def webhook(api, headers, call, name=None, **args):
    message = {"type": "end-of-call-report", "call": call}
    if name:
        utterance = args.pop("utterance", "Yes, that is confirmed.")
        message.update(
            {
                "type": "tool-calls",
                "toolCallList": [
                    {
                        "id": "tool",
                        "function": {"name": name, "arguments": {"booking_id": call["metadata"]["booking_id"], **args}},
                    }
                ],
                "artifact": {"messages": [{"role": "user", "message": utterance}]},
            }
        )
    return api.client.post("/v1/vapi/webhook", json={"message": message}, headers=headers)


def test_confirmation_and_replay(api, monkeypatch):
    secret, patient = configure(api, monkeypatch), api.login(PHONE)
    call, visit, day = schedule(api, monkeypatch, patient)
    assert webhook(api, {"x-vapi-secret": "wrong"}, call).status_code == 401
    assert (
        "Nothing was saved"
        in webhook(
            api, secret, call, "confirm_booking", date=day, time="10:30", utterance="No, that is not available."
        ).json()["results"][0]["result"]
    )
    for _ in range(2):
        result = webhook(api, secret, call, "confirm_booking", date=day, time="10:30")
        assert (
            "booked" in result.json()["results"][0]["result"] and "10:30 IST" in result.json()["results"][0]["result"]
        )
    conflict = webhook(api, secret, call, "confirm_booking", date=day, time="11:00")
    assert "10:30 IST" in conflict.json()["results"][0]["result"]
    assert webhook(api, secret, call).status_code == 200
    home = api.client.get("/v1/home", headers=patient).json()
    assert home["appointments"][0]["status"] == "confirmed"
    assert home["appointments"][0]["slot"] == f"{day}T10:30+05:30"
    assert home["reminders"][0]["times"] == ["08:30"]
    assert len(home["reminders"]) == 1
    assert sum(e["kind"] == "clinic_confirmed" for e in home["timeline"]) == 1
    assert next(e for e in home["timeline"] if e["kind"] == "clinic_confirmed")["visit_id"] == visit["id"]
    assert api.client.post(f"/v1/me/visits/{visit['id']}/call-clinic", headers=patient).status_code == 409


def test_decline_and_no_answer(api, monkeypatch):
    secret, patient = configure(api, monkeypatch), api.login(PHONE)
    coordinator = api.login("9000000001")
    call, visit, _ = schedule(api, monkeypatch, patient)
    response = webhook(api, secret, call, "decline_booking", reason="full", next_available="Thursday 4 pm")
    assert "has not confirmed" in response.json()["results"][0]["result"]
    desk = api.client.get("/v1/coordinator/tasks", headers=coordinator).json()["tasks"]
    assert len(desk) == 1 and "Thursday 4 pm" in desk[0]["detail"]
    assert api.client.get("/v1/home", headers=patient).json()["appointments"][0]["status"] == "requested"
    retry = api.client.post(f"/v1/me/visits/{visit['id']}/call-clinic", headers=patient)
    assert retry.status_code == 202
    latest = api.client.get("/v1/home", headers=patient).json()["appointments"][0]["clinic_booking_id"]
    assert latest != call["metadata"]["booking_id"]
    retry_call = {**call, "metadata": {"booking_id": latest}}
    assert webhook(api, secret, retry_call).status_code == 200
    statuses = {
        t["clinic_status"] for t in api.client.get("/v1/coordinator/tasks", headers=coordinator).json()["tasks"]
    }
    assert statuses == {"no_answer", "declined"}


def test_local_booking_fallback_without_outbound_config(api, monkeypatch):
    configure(api, monkeypatch)
    monkeypatch.setattr(api.c.settings, "vapi_outbound_number_id", "")
    patient = api.login(PHONE)
    card = api.propose(patient, {"type": "book_appointment", "specialty": "gynaecology", "agreed": True})
    assert not card["result"].get("clinic_request")
    assert api.client.get("/v1/home", headers=patient).json()["appointments"][0]["status"] == "booked"


def test_profile_doctor_selection_validates_and_routes_to_selected_number(api, monkeypatch):
    configure(api, monkeypatch)
    alternate = "+919000000098"
    monkeypatch.setattr(api.c.settings, "demo_clinic_alternates", f"{alternate},+919000000097")
    patient = api.login(PHONE)
    path = "/v1/me/clinic-doctors"
    initial = api.client.get(path, headers=patient).json()
    assert len(initial["doctors"]) == 3
    default, selected, _ = initial["doctors"]
    assert initial["selected_id"] == default["id"] and default["is_default"]
    assert selected["phone_ending"] == alternate[-4:] and alternate not in str(initial)
    assert api.client.put(path, headers=patient, json={"doctor_id": "doc_0000000000000000"}).status_code == 422
    response = api.client.put(path, headers=patient, json={"doctor_id": selected["id"]})
    assert response.status_code == 200 and response.json()["selected_id"] == selected["id"]
    assert api.client.get(path, headers=patient).json()["selected_id"] == selected["id"]
    coordinator = api.login("9000000001")
    assert api.client.put(path, headers=coordinator, json={"doctor_id": selected["id"]}).status_code == 403
    schedule(api, monkeypatch, patient, expected_phone=alternate)


def test_ended_call_without_webhook_is_reconciled(api, monkeypatch):
    configure(api, monkeypatch)
    patient = api.login(PHONE)
    call, _, _ = schedule(api, monkeypatch, patient)
    booking_id = call["metadata"]["booking_id"]

    async def earlier_start():
        booking = await api.c.store.get("clinic_calls", booking_id)
        assert booking["vapi_call_id"] == call["id"]
        await api.c.store.put("clinic_calls", {**booking, "started_at": (now() - timedelta(seconds=25)).isoformat()})

    class Provider:
        async def get(self, url, **kwargs):
            assert url.endswith("/synthetic-call")
            return httpx.Response(200, request=httpx.Request("GET", url), json={"status": "ended"})

    api.client.portal.call(earlier_start)
    monkeypatch.setattr(clinic_call.http, "client", lambda: Provider())
    home = api.client.get("/v1/home", headers=patient).json()
    assert home["appointments"][0]["clinic_status"] == "no_answer"
    assert any(e["kind"] == "clinic_no_answer" for e in home["timeline"])
