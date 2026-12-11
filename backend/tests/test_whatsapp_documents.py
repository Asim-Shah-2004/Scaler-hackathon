import base64
import hmac
from urllib.parse import parse_qs, urlsplit

import httpx

from app.core.clock import iso_now
from app.services import doctor_note, whatsapp_out
from tests.test_clinic_call import PHONE, configure, schedule, webhook
from tests.test_whatsapp import configured, deliver

ACCOUNT = "AC" + "a" * 32
SID = "SM" + "b" * 32
PDF = b"%PDF-1.4\n% fixture from app export\n%%EOF\n"


def save_note(api, patient, complaint="Shoulder hurts after lifting.", *, with_pdf=True):
    profile = api.client.get("/v1/me", headers=patient).json()
    user = api.client.portal.call(api.c.store.get, "users", profile["id"])
    note = {
        **doctor_note._parse("{}"),
        "id": profile["id"],
        "user_id": profile["id"],
        "created_at": iso_now(),
        "chief_complaint": complaint,
    }
    note["text"] = doctor_note.render(note, user)
    saved = api.client.portal.call(api.c.store.put, doctor_note.COLLECTION, note)
    if with_pdf:
        upload_pdf(api, patient, saved)
    return saved


def upload_pdf(api, patient, note):
    response = api.client.put(
        "/v1/me/doctor-note/pdf",
        headers=patient,
        data={"note_created_at": note["created_at"], "layout": "clinical-summary-v1"},
        files={"pdf": ("sakhi-doctor-note.pdf", PDF, "application/pdf")},
    )
    assert response.status_code == 200, response.text


def approve(api, patient, note, mode="auto"):
    doctor = api.client.get("/v1/me/clinic-doctors", headers=patient).json()["selected_id"]
    response = api.client.put(
        "/v1/me/doctor-note/clinic-approval",
        headers=patient,
        json={"doctor_id": doctor, "note_created_at": note["created_at"], "mode": mode},
    )
    assert response.status_code == 200, response.text


def mock_messages(monkeypatch):
    submitted = []

    class Twilio:
        async def post(self, url, **request):
            assert url.endswith(f"/Accounts/{ACCOUNT}/Messages.json")
            submitted.append(request["data"])
            return httpx.Response(201, request=httpx.Request("POST", url), json={"sid": SID, "status": "queued"})

    monkeypatch.setattr(whatsapp_out.http, "client", lambda: Twilio())
    return submitted


def send_clinic_ready(api, settings, phone):
    return deliver(api, settings, phone, "CLINIC READY", media={"AccountSid": ACCOUNT})


def authenticate_delivery(api, settings, url, **data):
    signed = url + "".join(key + data[key] for key in sorted(data))
    signature = base64.b64encode(hmac.digest(settings.twilio_auth_token.encode(), signed.encode(), "sha1")).decode()
    return api.client.post(urlsplit(url).path, data=data, headers={"X-Twilio-Signature": signature})


def test_booking_can_send_approved_pdf_once_after_confirming(api, monkeypatch):
    secret = configure(api, monkeypatch)
    settings = configured(api)
    patient = api.login(PHONE)
    approve(api, patient, save_note(api, patient))
    assert "ready to receive" in send_clinic_ready(api, settings, settings.demo_clinic_phone).text
    call, _, day = schedule(api, monkeypatch, patient)
    messages = mock_messages(monkeypatch)
    assert (
        "Nothing was saved"
        in webhook(api, secret, call, "confirm_booking", date=day, time="10:30", utterance="No, not available.").json()[
            "results"
        ][0]["result"]
    )
    assert not messages
    confirmed = webhook(api, secret, call, "confirm_booking", date=day, time="10:30").json()["results"][0]["result"]
    assert "is booked" in confirmed and "submitted" in confirmed
    webhook(api, secret, call, "confirm_booking", date=day, time="10:30")
    assert len(messages) == 2
    assert messages[0]["To"] == f"whatsapp:{settings.demo_clinic_phone}"
    assert "Body" not in messages[0]
    assert "approved note" in messages[1]["Body"] and messages[1]["To"] == messages[0]["To"]
    path = urlsplit(messages[0]["MediaUrl"]).path
    response = api.client.get(path)
    assert response.content == PDF
    assert response.headers["content-type"] == "application/pdf"
    assert api.client.head(path).headers["content-length"] == str(len(response.content))
    assert api.client.get(path.replace(".pdf", ".png")).status_code == 404
    assert api.client.post(urlsplit(messages[0]["StatusCallback"]).path, data={"MessageSid": SID}).status_code == 403
    callback = authenticate_delivery(
        api, settings, messages[0]["StatusCallback"], MessageStatus="delivered", MessageSid=SID
    )
    assert callback.status_code == 204
    token = path.split("/")[-2]
    file = api.client.portal.call(api.c.store.get, whatsapp_out.FILES, token)
    assert file["status"] == "delivered"
    api.client.portal.call(api.c.store.put, whatsapp_out.FILES, {**file, "expires_at": 0})
    assert api.client.get(path).status_code == 404


def test_request_mode_waits_for_clinic_and_rejects_unapproved_sharing(api, monkeypatch):
    secret = configure(api, monkeypatch)
    settings = configured(api)
    patient = api.login(PHONE)
    call, _, day = schedule(api, monkeypatch, patient)
    messages = mock_messages(monkeypatch)
    request = "Please send the doctor's note on WhatsApp."
    answer = webhook(api, secret, call, "share_approved_note", utterance=request).json()["results"][0]["result"]
    assert "approval" in answer
    assert not messages
    approve(api, patient, save_note(api, patient), "request")
    assert "booked" in webhook(api, secret, call, "confirm_booking", date=day, time="10:30").text
    assert not messages
    assert (
        "Ask the clinic"
        in webhook(api, secret, call, "share_approved_note", utterance="Do not send me the note on WhatsApp.").text
    )
    assert "CLINIC READY" in webhook(api, secret, call, "share_approved_note", utterance=request).text
    assert not messages
    webhook(api, secret, call)
    send_clinic_ready(api, settings, "+919876543210")
    assert not messages
    send_clinic_ready(api, settings, settings.demo_clinic_phone)
    send_clinic_ready(api, settings, settings.demo_clinic_phone)
    assert len(messages) == 2


def test_refreshing_the_note_invalidates_clinic_approval(api, monkeypatch):
    secret = configure(api, monkeypatch)
    settings = configured(api)
    patient = api.login(PHONE)
    approve(api, patient, save_note(api, patient))
    save_note(api, patient, "Replace this with the new symptom.")
    assert api.client.get("/v1/me/doctor-note/clinic-approval", headers=patient).json()["approval"] is None
    send_clinic_ready(api, settings, settings.demo_clinic_phone)
    call, _, day = schedule(api, monkeypatch, patient)
    messages = mock_messages(monkeypatch)
    assert "no longer available" in webhook(api, secret, call, "confirm_booking", date=day, time="10:30").text
    assert not messages


def test_voice_sends_patient_their_own_pdf_only_on_request(api, monkeypatch):
    settings = configured(api)
    patient = api.login(PHONE)
    save_note(api, patient)
    url = api.client.post("/v1/whatsapp/link", headers=patient).json()["url"]
    code = parse_qs(urlsplit(url).query)["text"][0]
    deliver(api, settings, PHONE, code, media={"AccountSid": ACCOUNT})
    messages = mock_messages(monkeypatch)
    api.turn(patient, "Don't send my doctor note on WhatsApp.")
    api.turn(patient, "Send it on WhatsApp.")
    assert not messages
    api.turn(patient, "Send my doctor note to me on WhatsApp.")
    assert len(messages) == 2
    assert messages[0]["To"] == f"whatsapp:{PHONE}"
    assert messages[0]["MediaUrl"].endswith("/sakhi-doctor-note.pdf")


def test_voice_asks_the_app_to_render_when_the_pdf_is_missing(api, monkeypatch):
    settings = configured(api)
    patient = api.login(PHONE)
    note = save_note(api, patient, with_pdf=False)
    url = api.client.post("/v1/whatsapp/link", headers=patient).json()["url"]
    code = parse_qs(urlsplit(url).query)["text"][0]
    deliver(api, settings, PHONE, code, media={"AccountSid": ACCOUNT})
    messages = mock_messages(monkeypatch)
    assert {"type": "prepare_doctor_note_send"} in api.turn(patient, "Send my doctor note on WhatsApp.")
    assert not messages
    upload_pdf(api, patient, note)
    assert api.client.post("/v1/me/whatsapp/send", headers=patient, json={"what": "doctor_note"}).status_code == 200
    assert api.client.get(urlsplit(messages[0]["MediaUrl"]).path).content == PDF
