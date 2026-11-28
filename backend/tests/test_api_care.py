from app.domain import slots
from tests.fakes import reply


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
