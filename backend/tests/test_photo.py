from base64 import b64decode

import orjson

PNG = b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1sAAAAASUVORK5CYII=")

READ = orjson.dumps(
    {
        "kind": "prescription",
        "summary": "Iron and folic acid for one month.",
        "medicines": [
            {"name": "Ferrous sulphate 200mg", "how": "after food", "times": ["08:00", "21:00"], "days": 30},
            {"name": "Mefenamic acid", "how": "only for pain", "times": [], "days": None},
        ],
        "tests": ["CBC"],
    }
).decode()


def test_prescription_photo_gives_summary_and_reminder_offer(api):
    api.c.groq.replies.append(READ)
    headers = api.login()
    files = {"image": ("rx.png", PNG, "image/png")}
    body = api.client.post("/v1/voice/photo", files=files, data={"language": "en-IN"}, headers=headers).json()
    assert body["kind"] == "prescription" and body["text"].startswith("Iron")
    kinds = [(card["type"], card["status"]) for card in body["cards"]]
    assert kinds == [("info", "done"), ("reminder", "proposed")]
    history = api.client.get("/v1/history", headers=headers).json()
    assert history[-1]["text"].startswith("Iron")


def test_non_image_upload_is_rejected(api):
    files = {"image": ("a.txt", b"hello", "text/plain")}
    assert api.client.post("/v1/voice/photo", files=files, headers=api.login()).status_code == 415


def test_document_preview_does_not_populate_history_or_create_reminders(api):
    api.c.groq.replies.append(READ)
    headers = api.login()
    result = api.client.post(
        "/v1/voice/photo",
        files={"image": ("rx.png", PNG, "image/png")},
        data={"preview": True},
        headers=headers,
    )
    assert result.status_code == 200
    assert "Ferrous sulphate" in result.json()["text"]
    assert result.json()["cards"] == []
    assert api.client.get("/v1/history", headers=headers).json() == []
    assert api.client.get("/v1/me/care-notes", headers=headers).json() == []


def test_dose_code_sets_reminder_times():
    from app.services.vision import _times

    assert _times({"code": "1-0-1", "times": ["08:00", "14:00", "21:00"]}) == ["08:00", "21:00"]
    assert _times({"code": "0-0-1"}) == ["21:00"]
    assert _times({"code": None, "times": ["09:00", "bad"]}) == ["09:00"]
