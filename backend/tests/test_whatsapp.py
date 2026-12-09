import base64
import hmac
from urllib.parse import parse_qs, urlsplit

from app.api import routes_whatsapp
from tests.fakes import reply


def configured(api):
    routes_whatsapp.LINK_LIMIT._buckets.clear()
    routes_whatsapp.CHAT_LIMIT._buckets.clear()
    settings = api.c.settings
    settings.whatsapp_number = "+919000000004"
    settings.whatsapp_webhook_url = "https://example.com/v1/whatsapp/inbound"
    settings.twilio_auth_token = "fixture-token"
    return settings


def deliver(api, settings, sender, body, signature=None, *, sid=None, media=None):
    data = {"From": f"whatsapp:{sender}", "To": f"whatsapp:{settings.whatsapp_number}", "Body": body}
    if sid:
        data["MessageSid"] = sid
    if media:
        data.update(media)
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
    assert (
        "<Message><Body>Upcoming visits: 0\nReminders: 0</Body></Message>"
        in deliver(api, settings, owner, "SUMMARY").text
    )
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


def test_linked_whatsapp_dialogue_is_remembered(api):
    settings = configured(api)
    owner = "+919876543210"
    headers = api.login(owner)
    url = api.client.post("/v1/whatsapp/link", headers=headers).json()["url"]
    body = parse_qs(urlsplit(url).query)["text"][0]
    assert "WhatsApp is connected" in deliver(api, settings, owner, body).text
    api.c.groq.replies.append(reply("You can review that in the app.", {"type": "open_document_review"}))
    sid = "SM" + "c" * 32
    response = deliver(api, settings, owner, "Where can I review my report?", sid=sid)
    assert "<Message><Body>You can review that in the app.</Body></Message>" in response.text
    assert deliver(api, settings, owner, "Where can I review my report?", sid=sid).text == "<Response></Response>"
    history = api.client.get("/v1/history", headers=headers).json()
    assert [item["role"] for item in history] == ["user", "assistant"]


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


def test_sandbox_greeting_and_linked_talk(api):
    settings = configured(api)
    owner = "+919876543210"
    headers = api.login(owner)
    assert "link" in deliver(api, settings, owner, "hi").text.lower()
    url = api.client.post("/v1/whatsapp/link", headers=headers).json()["url"]
    body = parse_qs(urlsplit(url).query)["text"][0]
    assert "WhatsApp is connected" in deliver(api, settings, owner, body).text
    assert "talk to Sakhi here" in deliver(api, settings, owner, "TALK").text


def test_twilio_attachment_follows_documented_cdn_without_forwarding_auth(monkeypatch):
    import asyncio

    import httpx

    visited = []

    def handler(request):
        visited.append(request.url.host)
        if request.url.host == "api.twilio.com":
            assert request.headers["authorization"].startswith("Basic ")
            return httpx.Response(302, headers={"location": "https://mms.twiliocdn.com/example?temporary=1"})
        assert "authorization" not in request.headers
        return httpx.Response(200, content=b"attachment")

    async def read():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            monkeypatch.setattr(routes_whatsapp.http, "client", lambda: client)
            return await routes_whatsapp._attachment(
                "https://api.twilio.com/example", ("account", "token"), allow_redirect=True
            )

    assert asyncio.run(read()) == b"attachment"
    assert visited == ["api.twilio.com", "mms.twiliocdn.com"]


def test_linked_photo_question_and_audio_roundtrip(api, monkeypatch):
    settings = configured(api)
    owner = "+919876543210"
    headers = api.login(owner)
    url = api.client.post("/v1/whatsapp/link", headers=headers).json()["url"]
    confirmation = parse_qs(urlsplit(url).query)["text"][0]
    assert "WhatsApp is connected" in deliver(api, settings, owner, confirmation).text
    jpeg = b"\xff\xd8\xfffixture"
    question = "What does this report say?"

    async def attachment(url, auth, *, allow_redirect):
        return jpeg

    async def analyze(*args, **kwargs):
        assert kwargs["question"] == question
        return {"kind": "report", "text": "Fixture report explanation"}

    monkeypatch.setattr(routes_whatsapp, "_attachment", attachment)
    monkeypatch.setattr(routes_whatsapp.vision, "read_photo", analyze)
    account = "AC" + "a" * 32

    def send_media(sid, mime, caption):
        return deliver(
            api,
            settings,
            owner,
            caption,
            sid=sid,
            media={
                "AccountSid": account,
                "NumMedia": "1",
                "MediaUrl0": f"https://api.twilio.com/2010-04-01/Accounts/{account}/Messages/{sid}/Media/ME" + "b" * 32,
                "MediaContentType0": mime,
            },
        )

    assert "Fixture report explanation" in send_media("SM" + "c" * 32, "image/jpeg", question).text
    [note] = api.client.get("/v1/me/care-notes", headers=headers).json()
    assert note["has_source"]
    path = "/v1/me/care-notes/" + note["id"].split(":")[1] + "/source"
    assert api.client.get(path, headers=headers).content == jpeg
    assert api.client.get(path, headers=api.login("+919876543211")).status_code == 404

    api.c.groq.replies.append(reply("Fixture reply to voice note"))
    voice = send_media("SM" + "d" * 32, "audio/ogg", "").text
    assert "Fixture reply to voice note" in voice
    if "<Media>" in voice:
        url = voice.split("<Media>")[1].split("</Media>")[0]
        assert api.client.get("/v1/whatsapp/audio/" + url.rsplit("/", 1)[1]).status_code == 200


def test_long_replies_split_at_sentences():
    from app.api.routes_whatsapp import parts

    text = " ".join(f"Sentence number {n} is here." for n in range(200))
    chunks = parts(text)
    assert all(len(chunk) <= 1500 and chunk.endswith(".") for chunk in chunks)
    assert " ".join(chunks).startswith("Sentence number 0")


def test_name_questions_are_recognised():
    from app.agent.turn import NAME_QUESTION

    assert all(NAME_QUESTION.search(q) for q in ["whats my name", "what is my name?", "who am I", "मेरा नाम क्या है"])
    assert not NAME_QUESTION.search("my name is Asha")


def test_profile_questions_are_recognised():
    from app.agent.turn import PROFILE_QUESTION

    assert all(PROFILE_QUESTION.search(q) for q in ["look up my profile", "show me my details", "what's in my profile"])
    assert not PROFILE_QUESTION.search("update my profile name")
