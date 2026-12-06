import base64
import hmac
from urllib.parse import parse_qs, urlsplit

from app.api import routes_whatsapp
from tests.fakes import reply


def configured(api):
    routes_whatsapp.LINK_LIMIT._buckets.clear()
    settings = api.c.settings
    settings.whatsapp_number = "+919000000004"
    settings.whatsapp_webhook_url = "https://example.com/v1/whatsapp/inbound"
    settings.twilio_auth_token = "fixture-token"
    return settings


def deliver(api, settings, sender, body, signature=None, *, sid=None):
    data = {"From": f"whatsapp:{sender}", "To": f"whatsapp:{settings.whatsapp_number}", "Body": body}
    if sid:
        data["MessageSid"] = sid
    if signature is None:
        signed = settings.whatsapp_webhook_url + "".join(key + data[key] for key in sorted(data))
        signature = base64.b64encode(hmac.digest(settings.twilio_auth_token.encode(), signed.encode(), "sha1")).decode()
    return api.client.post("/v1/whatsapp/inbound", data=data, headers={"X-Twilio-Signature": signature})


def test_whatsapp_requires_signed_confirmation_from_same_phone(api):
    settings = configured(api)
    owner = "+919876543210"
    headers = api.login(owner)
    api.login("+919876543211")
    assert api.client.get("/v1/whatsapp", headers=headers).json() == {"configured": True, "connected": False}
    url = api.client.post("/v1/whatsapp/link", headers=headers).json()["url"]
    parts = urlsplit(url)
    assert parts.netloc == "wa.me"
    body = parse_qs(parts.query)["text"][0]
    assert api.client.get("/v1/whatsapp", headers=headers).json()["pending"]
    assert deliver(api, settings, owner, "join chemical-plenty").text == "<Response></Response>"
    assert deliver(api, settings, owner, body, "invalid").status_code == 403
    assert deliver(api, settings, "+919876543211", body).text == "<Response></Response>"
    assert not api.client.get("/v1/whatsapp", headers=headers).json()["connected"]

    confirmed = deliver(api, settings, owner, body)
    assert "WhatsApp is connected" in confirmed.text
    assert api.client.get("/v1/whatsapp", headers=headers).json()["connected"]
    assert "WhatsApp is connected" in deliver(api, settings, owner, "STATUS").text
    assert "https://example.com/app/?open=summary" in deliver(api, settings, owner, "SUMMARY").text
    assert deliver(api, settings, owner, body).text == "<Response></Response>"
    api.client.delete("/v1/whatsapp/link", headers=headers)
    assert deliver(api, settings, owner, "SUMMARY").text == "<Response></Response>"
    assert deliver(api, settings, owner, body).text == "<Response></Response>"
    assert not api.client.get("/v1/whatsapp", headers=headers).json()["connected"]


def test_whatsapp_codes_expire_and_delete_data_unlinks(api, monkeypatch):
    settings = configured(api)
    owner = "+919876543210"
    headers = api.login(owner)
    monkeypatch.setattr(routes_whatsapp, "EXPIRES_IN", -1)
    expired_url = api.client.post("/v1/whatsapp/link", headers=headers).json()["url"]
    expired = parse_qs(urlsplit(expired_url).query)["text"][0]
    assert deliver(api, settings, owner, expired).text == "<Response></Response>"
    monkeypatch.setattr(routes_whatsapp, "EXPIRES_IN", 600)
    url = api.client.post("/v1/whatsapp/link", headers=headers).json()["url"]
    body = parse_qs(urlsplit(url).query)["text"][0]
    assert "WhatsApp is connected" in deliver(api, settings, owner, body).text
    assert api.client.delete("/v1/me/data", headers=headers).json()["removed"] == 1
    assert not api.client.get("/v1/whatsapp", headers=headers).json()["connected"]


def test_linked_whatsapp_dialogue_hands_off_without_mutating_history(api):
    settings = configured(api)
    owner = "+919876543210"
    headers = api.login(owner)
    url = api.client.post("/v1/whatsapp/link", headers=headers).json()["url"]
    body = parse_qs(urlsplit(url).query)["text"][0]
    assert "WhatsApp is connected" in deliver(api, settings, owner, body).text
    api.c.groq.replies.append(reply("You can review that in the app.", {"type": "open_document_review"}))
    sid = "SM" + "c" * 32
    response = deliver(api, settings, owner, "Where can I review my report?", sid=sid)
    assert "https://example.com/app/?open=documents" in response.text
    assert deliver(api, settings, owner, "Where can I review my report?", sid=sid).text == "<Response></Response>"
    assert api.client.get("/v1/history", headers=headers).json() == []


def test_delivery_status_checks_its_own_webhook_signature(api):
    settings = configured(api)
    data = {"MessageSid": "SM123", "MessageStatus": "delivered"}
    url = settings.whatsapp_webhook_url.rsplit("/", 1)[0] + "/status"
    signed = url + "".join(key + data[key] for key in sorted(data))
    signature = base64.b64encode(hmac.digest(settings.twilio_auth_token.encode(), signed.encode(), "sha1")).decode()
    route = "/v1/whatsapp/status"
    assert api.client.post(route, data=data).status_code == 403
    response = api.client.post(route, data=data, headers={"X-Twilio-Signature": signature})
    assert response.status_code == 204
