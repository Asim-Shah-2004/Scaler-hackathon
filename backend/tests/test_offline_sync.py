from datetime import timedelta

from app.core.clock import today


def test_cycle_sync_retries_and_preserves_remote_changes(api):
    headers = api.login()
    day = today().isoformat()
    endpoint = f"/v1/offline/cycle/days/{day}"
    offline = {"before": None, "after": {"flow": "light", "note": "first entry"}}

    saved = api.client.put(endpoint, headers=headers, json=offline)
    assert saved.status_code == 200
    assert api.client.put(endpoint, headers=headers, json=offline).json() == saved.json()

    assert api.client.put(f"/v1/cycle/days/{day}", headers=headers, json={"flow": "heavy"}).status_code == 200
    assert api.client.put(endpoint, headers=headers, json=offline).status_code == 409
    entries = api.client.get("/v1/cycle/days", headers=headers).json()
    assert len(entries) == 1
    assert entries[0]["flow"] == "heavy"


def test_reminder_sync_retries_and_checks_account(api):
    headers = api.login()
    created = api.client.post(
        "/v1/reminders",
        headers=headers,
        json={"title": "Walk", "day": (today() + timedelta(days=1)).isoformat(), "time": "15:00"},
    )
    assert created.status_code == 201
    endpoint = f"/v1/offline/reminders/{created.json()['id']}"
    offline = {"before": "Walk", "title": "Evening walk"}
    assert api.client.patch(endpoint, headers=headers, json=offline).status_code == 200
    assert api.client.patch(endpoint, headers=headers, json=offline).json()["title"] == "Evening walk"
    stale = api.client.patch(endpoint, headers=headers, json={"before": "Walk", "title": "Other title"})
    assert stale.status_code == 409
    other = api.login("+919876543211")
    assert api.client.patch(endpoint, headers=other, json=offline).status_code == 409
    reminders = api.client.get("/v1/home", headers=headers).json()["reminders"]
    assert [reminder["title"] for reminder in reminders] == ["Evening walk"]


def test_offline_reminder_creation_replays_without_two_reminders(api):
    headers = api.login()
    params = {
        "operation": "b71d8969-65df-47d8-afec-97bdd933a08e",
        "day": (today() + timedelta(days=1)).isoformat(),
        "title": "Evening walk",
        "time": "15:00",
    }
    first = api.client.post("/v1/offline/reminders", headers=headers, json=params)
    retry = api.client.post("/v1/offline/reminders", headers=headers, json=params)
    assert (first.status_code, retry.status_code) == (201, 201)
    assert first.json() == retry.json()
    assert len(api.client.get("/v1/home", headers=headers).json()["reminders"]) == 1


def test_offline_period_creation_retries_and_rejects_stale_edit(api):
    headers = api.login()
    day = today().isoformat()
    endpoint = f"/v1/offline/periods/{day}"
    change = {"before": None, "after": {"start_date": day, "flow": "light"}}
    saved = api.client.put(endpoint, headers=headers, json=change)
    assert saved.status_code == 200
    assert api.client.put(endpoint, headers=headers, json=change).json() == saved.json()
    assert api.client.post("/v1/periods", headers=headers, json={"start_date": day, "flow": "heavy"}).status_code == 200
    assert api.client.put(endpoint, headers=headers, json=change).status_code == 409
    periods = api.client.get("/v1/home", headers=headers).json()["periods"]
    assert [period["flow"] for period in periods] == ["heavy"]
