import json
from datetime import timedelta

import httpx

from app.core.clock import today
from app.domain import slots
from tests.fakes import reply


def test_confirmed_canvas_data_is_private_retryable_and_forgettable(api):
    owner = api.login("9876543210")
    other = api.login("9876500000")
    client_id = "4287630c-d13b-4f94-93f1-2e5cf6c3ab50"
    mark = {"id": client_id, "region": "lower_back", "x": 0, "y": 0.2, "z": -0.15}
    note = {"id": client_id, "kind": "question", "text": "When should I bring my report?"}
    for path, draft in (("/v1/me/body-marks", mark), ("/v1/me/care-notes", note)):
        saved = api.client.post(path, json=draft, headers=owner)
        assert saved.status_code == 201
        assert api.client.post(path, json=draft, headers=owner).json() == saved.json()
        assert api.client.get(path, headers=owner).json() == [saved.json()]
        assert api.client.get(path, headers=other).json() == []
    assert api.client.delete("/v1/me/data", headers=owner).json()["removed"] == 2
    assert api.client.get("/v1/me/body-marks", headers=owner).json() == []
    assert api.client.get("/v1/me/care-notes", headers=owner).json() == []


def test_voice_body_map_opens_as_preview(api):
    headers = api.login()
    api.c.groq.replies.append(reply("Is this the area?", {"type": "show_body_map", "region": "left_side"}))
    events = api.turn(headers, text="Show where it hurts on my left side")
    assert {"type": "ui", "action": {"type": "show_body_map", "region": "left_side"}} in events
    assert api.client.get("/v1/me/body-marks", headers=headers).json() == []


def test_voice_provider_search_keeps_the_provider_screen(api):
    headers = api.login()
    api.c.groq.replies.append(reply("I'll look for a doctor.", {"type": "open_research"}))
    events = api.turn(headers, text="Research gynaecologists in Bengaluru")
    assert [event["action"] for event in events if event["type"] == "ui"] == [
        {"type": "find_providers", "specialty": "gynaecology", "city": "Bengaluru"}
    ]


def test_period_log_followup_opens_form_and_explains_without_the_model(api):
    headers = api.login()
    api.c.groq.replies.append(reply("There is a period tracker. Would you like to log a new period?"))
    api.turn(headers, text="What all can I do here?")
    events = api.turn(headers, text="Sure, open the page in front of me, open the log, log a new one and show me how.")
    assert [event["action"] for event in events if event["type"] == "ui"] == [{"type": "open_period_log"}]
    assert "सेव दबाएँ" in next(event["text"] for event in events if event["type"] == "text")
    assert events[-1]["type"] == "done"
    assert len(api.c.groq.payloads) == 1
    assert api.client.get("/v1/home", headers=headers).json()["periods"] == []


def test_voice_navigation_acknowledges_action_when_model_gives_no_speech(api):
    api.c.groq.replies.append('{"actions":[]}###')
    events = api.turn(api.login(), text="Open reminders")
    assert [event["action"] for event in events if event["type"] == "ui"] == [
        {"type": "navigate", "screen": "reminders"}
    ]
    assert any(event["type"] == "text" for event in events)
    assert events[-1]["type"] == "done"


def test_manual_reminder_save_is_idempotent_and_private(api):
    from datetime import timedelta

    from app.core.clock import today

    owner = api.login()
    body = {"title": "Bring the report", "day": (today() + timedelta(days=1)).isoformat(), "time": "08:00"}
    first = api.client.post("/v1/reminders", headers=owner, json=body)
    assert first.status_code == 201
    duplicate = api.client.post("/v1/reminders", headers=owner, json=body)
    assert duplicate.json()["id"] == first.json()["id"]
    assert len(api.client.get("/v1/home", headers=owner).json()["reminders"]) == 1
    assert api.client.get("/v1/home", headers=api.login("+919876543211")).json()["reminders"] == []


def test_voice_opens_cycle_health_views_without_changing_the_profile(api):
    headers = api.login()
    previous = api.client.get("/v1/me", headers=headers).json()
    for utterance, panel in [("Open my pregnancy tracker", "pregnancy"), ("Show me the health check-in", "checkin")]:
        api.c.groq.replies.append(reply("Here it is."))
        events = api.turn(headers, text=utterance)
        assert [event["action"]["panel"] for event in events if event["type"] == "ui"] == [panel]
        assert events[-1]["type"] == "done"
    assert api.client.get("/v1/me", headers=headers).json() == previous


def test_cycle_diary_is_private_and_voice_drafts_without_saving(api):
    owner = api.login()
    other = api.login("+919876543211")
    path = "/v1/cycle/days/2026-09-01"
    note = {"symptoms": ["cramps", " cramps "], "pain": 4, "note": "Personal note"}
    saved = api.client.put(path, json=note, headers=owner)
    assert saved.status_code == 200
    assert saved.json()["symptoms"] == ["cramps"]
    assert api.client.get("/v1/cycle/days", headers=other).json() == []
    assert api.client.put("/v1/cycle/days/2999-01-01", json=note, headers=owner).status_code == 422
    api.c.groq.replies.append(
        reply(
            "I opened a draft. Review it and tap Save.",
            {
                "type": "open_cycle_view",
                "panel": "diary",
                "day": "2026-09-01",
                "draft": {"sleep_hours": 7},
            },
        )
    )
    response = api.client.post(
        "/v1/voice/turn",
        headers=owner,
        data={
            "text": "Add seven hours of sleep for this day",
            "screen": "chat",
            "underlying_screen": "cycle",
            "cycle_panel": "diary",
            "cycle_day": "2026-09-01",
            "speak": "false",
        },
    )
    events = [json.loads(line) for line in response.text.splitlines()]
    assert next(event["action"]["draft"] for event in events if event["type"] == "ui") == {"sleep_hours": 7}
    context = json.loads(api.c.groq.payloads[-1]["messages"][0]["content"].rsplit("\n", 1)[-1])
    assert context["cycle_selected_day"] == "2026-09-01"
    assert context["cycle_selected_day_entry"]["pain"] == 4
    assert "note" not in context["cycle_selected_day_entry"]
    assert api.client.get("/v1/cycle/days", headers=owner).json() == [saved.json()]


def test_period_dates_validate_and_updates_preserve_previous_fields(api):
    headers = api.login()
    path = "/v1/periods"
    assert (
        api.client.post(path, headers=headers, json={"start_date": "2026-09-03", "end_date": "2026-09-01"}).status_code
        == 422
    )
    assert (
        api.client.post(path, headers=headers, json={"start_date": "2026-09-01", "end_date": "2026-09-04"}).status_code
        == 200
    )
    assert api.client.post(path, headers=headers, json={"start_date": "2026-09-01", "pain": 0}).status_code == 200
    (period,) = api.client.get("/v1/home", headers=headers).json()["periods"]
    assert period["end_date"] == "2026-09-04"
    assert period["pain"] == 0


def test_voice_provider_search_near_me_does_not_invent_city(api):
    api.c.groq.replies.append(reply("Use your location or enter a city to find doctors."))
    events = api.turn(api.login(), text="Find doctors near me")
    assert [event["action"] for event in events if event["type"] == "ui"] == [
        {"type": "find_providers", "specialty": "general", "city": None}
    ]


def test_voice_opens_a_named_lesson_and_a_provider_result(api):
    headers = api.login()
    api.c.groq.replies.extend([reply("Opening the lesson."), reply("Opening the listing.")])
    lesson = api.turn(headers, text="Start the endometriosis lesson")
    assert [event["action"] for event in lesson if event["type"] == "ui"] == [
        {"type": "open_research", "topic": "endometriosis", "step": None}
    ]
    response = api.client.post(
        "/v1/voice/turn",
        data={
            "language": "en-IN",
            "text": "Open the second doctor",
            "screen": "workspace",
            "workspace_panel": "providers",
        },
        headers=headers,
    )
    assert response.status_code == 200
    listing = [json.loads(line) for line in response.text.splitlines()]
    assert [event["action"] for event in listing if event["type"] == "ui"] == [
        {"type": "open_provider_details", "index": 1}
    ]


def test_anatomy_voice_passes_the_active_model_and_marks_a_structure(api):
    api.c.groq.replies.append(reply("The bladder is in front of the uterus."))
    response = api.client.post(
        "/v1/voice/turn",
        data={
            "language": "en-IN",
            "text": "Show me the bladder",
            "screen": "workspace",
            "workspace_panel": "research",
            "anatomy_topic": "pelvis",
            "anatomy_model": "overview",
        },
        headers=api.login(),
    )
    assert response.status_code == 200
    events = [json.loads(line) for line in response.text.splitlines()]
    assert [event["action"] for event in events if event["type"] == "ui"] == [
        {"type": "open_research", "topic": None, "step": "mark_bladder"}
    ]
    prompt = api.c.groq.payloads[-1]["messages"][0]["content"]
    context = json.loads(prompt.rsplit("\n", 1)[-1])
    assert context["anatomy_topic"] == "pelvis"
    assert context["anatomy_model"] == "overview"


def test_provider_search_uses_public_listings_and_excludes_closed_places(api, mock_http):
    headers = api.login()
    api.c.settings.google_places_api_key = "test-key"
    seen = mock_http(
        lambda request: httpx.Response(
            200,
            json={
                "places": [
                    {
                        "id": "active",
                        "displayName": {"text": "Fixture clinic"},
                        "formattedAddress": "Bengaluru",
                        "businessStatus": "OPERATIONAL",
                    },
                    {"id": "closed", "displayName": {"text": "Closed clinic"}, "businessStatus": "CLOSED_PERMANENTLY"},
                ]
            },
        )
    )
    result = api.client.post("/v1/providers/search", json={"city": "Bengaluru"}, headers=headers)
    assert result.status_code == 200
    assert result.json() == [{"id": "active", "name": "Fixture clinic", "address": "Bengaluru"}]
    (google_request,) = [request for request in seen if request.url.host == "places.googleapis.com"]
    body = json.loads(google_request.content)
    assert body == {"textQuery": "Gynaecologist near Bengaluru, India", "regionCode": "IN", "pageSize": 10}
    assert "Authorization" not in google_request.headers
    clinics = api.client.post(
        "/v1/providers/search", json={"city": "Bengaluru", "directory": "clinic"}, headers=headers
    )
    assert clinics.status_code == 200 and clinics.json() == result.json()
    last_request = [request for request in seen if request.url.host == "places.googleapis.com"][-1]
    assert json.loads(last_request.content)["textQuery"] == "Gynaecologist clinic near Bengaluru, India"


def test_provider_search_caps_google_requests_across_users(api, mock_http, monkeypatch):
    from app.api import routes_me

    monkeypatch.setattr(routes_me, "PROVIDER_DAILY_LIMIT", 1)
    api.c.settings.google_places_api_key = "test-key"
    seen = mock_http(lambda request: httpx.Response(200, json={"places": []}))
    path = "/v1/providers/search"
    data = {"city": "Bengaluru"}
    assert api.client.post(path, json=data, headers=api.login("9876543210")).status_code == 200
    assert api.client.post(path, json=data, headers=api.login("9876500000")).status_code == 429
    assert sum(request.url.host == "places.googleapis.com" for request in seen) == 1


def test_provider_details_returns_listed_data_and_rejects_unsafe_website(api, mock_http):
    api.c.settings.google_places_api_key = "test-key"
    seen = mock_http(
        lambda request: httpx.Response(
            200,
            json={
                "nationalPhoneNumber": "080 0000 0000",
                "websiteUri": "javascript:void(0)",
                "regularOpeningHours": {"weekdayDescriptions": ["Monday: 9:00 AM – 4:00 PM"]},
                "accessibilityOptions": {"wheelchairAccessibleEntrance": True},
            },
        ),
    )
    details = api.client.get("/v1/providers/fixture_clinic", headers=api.login()).json()
    assert details == {
        "phone": "080 0000 0000",
        "website": None,
        "hours": ["Monday: 9:00 AM – 4:00 PM"],
        "wheelchair_entrance": True,
    }
    assert any(req.url.path == "/v1/places/fixture_clinic" for req in seen)


def test_care_note_source_and_follow_up_are_private_and_retryable(api):
    owner = api.login("9876543210")
    other = api.login("9876500000")
    note_id = "992b7efb-1ca4-4c68-9e0b-96e91d5f9e9b"
    note = api.client.post(
        "/v1/me/care-notes",
        headers=owner,
        json={
            "id": note_id,
            "kind": "report",
            "text": "Reviewed report",
            "measurements": [{"name": "Result", "value": "0", "unit": "U", "source": "Result 0 U"}],
        },
    )
    assert note.status_code == 201
    assert note.json()["measurements"][0]["value"] == "0"
    source = f"/v1/me/care-notes/{note_id}/source"
    jpeg = b"\xff\xd8\xfftest"
    assert api.client.put(source, headers=other, files={"image": ("test.jpg", jpeg, "image/jpeg")}).status_code == 404
    saved = api.client.put(source, headers=owner, files={"image": ("test.jpg", jpeg, "image/jpeg")})
    assert saved.json()["has_source"] is True
    assert api.client.get(source, headers=owner).content == jpeg
    assert api.client.get(source, headers=other).status_code == 404
    endpoint = f"/v1/me/care-notes/{note_id}/follow-up"
    follow_up = {"title": "Bring my report", "day": (today() + timedelta(days=2)).isoformat(), "time": "08:00"}
    assert api.client.post(endpoint, headers=other, json=follow_up).status_code == 404
    planned = api.client.post(endpoint, headers=owner, json=follow_up)
    retry = api.client.post(endpoint, headers=owner, json=follow_up)
    assert planned.status_code == 201
    assert retry.json()["id"] == planned.json()["id"]
    assert len(api.client.get("/v1/home", headers=owner).json()["reminders"]) == 1


def book(api, headers):
    action = {"type": "book_appointment", "specialty": "gynaecology", "preferred_time": "11:00", "mode": "teleconsult"}
    return api.propose(headers, action)


def test_appointment_booking_creates_reminder_and_task(api):
    headers = api.login()
    card = book(api, headers)
    assert card["data"]["facility"]["teleconsult"] is True and card["data"]["slot"]
    confirmed = api.client.post(f"/v1/cards/{card['id']}/confirm", headers=headers).json()
    assert confirmed["status"] == "confirmed"
    home = api.client.get("/v1/home", headers=headers).json()
    assert home["appointments"][0]["slot"] == card["data"]["slot"]
    assert home["reminders"][0]["kind"] == "appointment"


def test_dismissed_card_cannot_be_confirmed(api):
    headers = api.login()
    card = book(api, headers)
    api.client.post(f"/v1/cards/{card['id']}/dismiss", headers=headers)
    again = api.client.post(f"/v1/cards/{card['id']}/confirm", headers=headers).json()
    assert again["status"] == "dismissed"


def test_cards_are_private_to_owner(api):
    owner = api.login("9876543210")
    card = book(api, owner)
    other = api.login("9876500000")
    assert api.client.post(f"/v1/cards/{card['id']}/confirm", headers=other).status_code == 404


def test_coordinator_flow_updates_patient_timeline(api):
    patient = api.login("9876543210")
    api.c.groq.replies.append(reply("कॉल करवा देती हूँ।", {"type": "request_callback", "reason": "report"}))
    card = next(e["card"] for e in api.turn(patient, text="call me") if e["type"] == "card")
    api.client.post(f"/v1/cards/{card['id']}/confirm", headers=patient)
    coordinator = api.login("9000000001")
    queue = api.client.get("/v1/coordinator/tasks", headers=coordinator).json()
    task = queue["tasks"][0]
    assert task["kind"] == "callback" and task["priority"] == "high" and queue["stats"]["urgent"] == 1
    api.client.patch(
        f"/v1/coordinator/tasks/{task['id']}", json={"status": "done", "note": "Called, all ok"}, headers=coordinator
    )
    titles = [e["title"] for e in api.client.get("/v1/home", headers=patient).json()["timeline"]]
    assert "Message from your care coordinator" in titles
    detail = api.client.get(f"/v1/coordinator/patients/{task['user_id']}", headers=coordinator).json()
    assert detail["profile"]["phone_full"] == "+919876543210"


def test_period_logging_and_cycle(api):
    headers = api.login()
    api.client.post("/v1/periods", json={"start_date": "2026-09-01"}, headers=headers)
    cycle = api.client.post("/v1/periods", json={"start_date": "2026-09-29", "pain": 6}, headers=headers).json()
    assert cycle["average_cycle_days"] == 28 and cycle["logged"] == 2


def test_forget_removes_personal_data(api):
    headers = api.login()
    book(api, headers)
    removed = api.client.delete("/v1/me/data", headers=headers).json()["removed"]
    assert removed >= 1
    assert api.client.get("/v1/home", headers=headers).json()["pending_cards"] == []


def test_slot_fallback_when_none(monkeypatch, api):
    monkeypatch.setattr(slots, "available", lambda *a, **k: [])
    headers = api.login()
    card = book(api, headers)
    confirmed = api.client.post(f"/v1/cards/{card['id']}/confirm", headers=headers).json()
    assert confirmed["result"] == {"error": "no_slot"}


def test_queue_shows_latest_patient_profile(api):
    patient = api.login("9876543210")
    api.c.groq.replies.append(reply("कॉल करवा देती हूँ।", {"type": "request_callback", "reason": "report"}))
    card = next(e["card"] for e in api.turn(patient, text="call me") if e["type"] == "card")
    api.client.post(f"/v1/cards/{card['id']}/confirm", headers=patient)
    api.client.patch("/v1/me", json={"name": "Meena", "city": "Indore"}, headers=patient)
    task = api.client.get("/v1/coordinator/tasks", headers=api.login("9000000001")).json()["tasks"][0]
    assert task["patient"]["name"] == "Meena" and task["patient"]["city"] == "Indore"


def test_visit_card_offers_other_times_and_moves_booking(api):
    headers = api.login()
    card = book(api, headers)
    assert card["slots"]
    api.client.post(f"/v1/cards/{card['id']}/confirm", headers=headers)
    new_slot = card["slots"][0]
    moved = api.client.post(f"/v1/cards/{card['id']}/slot", json={"slot": new_slot}, headers=headers).json()
    assert moved["data"]["slot"] == new_slot and card["data"]["slot"] in moved["slots"]
    home = api.client.get("/v1/home", headers=headers).json()
    assert home["appointments"][0]["slot"] == new_slot


def test_undo_cancels_the_booking(api):
    headers = api.login()
    card = book(api, headers)
    api.client.post(f"/v1/cards/{card['id']}/confirm", headers=headers)
    undone = api.client.post(f"/v1/cards/{card['id']}/undo", headers=headers).json()
    home = api.client.get("/v1/home", headers=headers).json()
    assert undone["status"] == "undone" and home["appointments"] == [] and home["reminders"] == []


def test_saying_undo_removes_the_last_saved_item(api):
    headers = api.login()
    card = book(api, headers)
    api.client.post(f"/v1/cards/{card['id']}/confirm", headers=headers)
    api.c.groq.replies.append(reply("हटा दिया।"))
    events = api.turn(headers, text="undo that")
    assert [e["card"]["status"] for e in events if e["type"] == "card"] == ["undone"]


def test_provider_preparation_saves_contextual_questions_and_only_one_reminder(api):
    headers = api.login()
    report = {
        "id": "83d6a6a7-97aa-48f7-ba3f-ba917fdb5826",
        "kind": "report",
        "text": "Synthetic document for a visit",
    }
    assert api.client.post("/v1/me/care-notes", headers=headers, json=report).status_code == 201
    provider = {"provider_id": "fixture-provider", "provider_name": "Example Doctor"}
    for _ in range(2):
        response = api.client.post("/v1/me/visit-preparation", headers=headers, json=provider)
        assert response.status_code == 201, response.text
        assert any("documents" in question for question in response.json()["questions"])
    home = api.client.get("/v1/home", headers=headers).json()
    assert len(home["reminders"]) == 1
    notes = api.client.get("/v1/me/care-notes", headers=headers).json()
    assert sum(note["kind"] == "question" for note in notes) == 1


def test_preference_suggestions_are_reviewable_and_never_autosaved(api):
    headers = api.login()
    api.c.groq.replies.append('{"preferences":["I sleep after midnight","I sleep after midnight"]}')
    result = api.client.post(
        "/v1/me/preference-draft",
        headers=headers,
        json={"include_recent": False, "answers": ["I sleep after midnight"]},
    )
    assert result.json() == {"preferences": ["I sleep after midnight"], "generated": True}
    assert api.client.get("/v1/me", headers=headers).json()["profile_preferences"] is None
    saved = api.client.patch("/v1/me", headers=headers, json={"profile_preferences": ["I prefer morning reminders"]})
    assert saved.json()["profile_preferences"] == ["I prefer morning reminders"]
