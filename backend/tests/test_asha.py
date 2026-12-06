import orjson

VISIT = orjson.dumps(
    {
        "name": "Sunita",
        "village": "Ward 4",
        "age": 24,
        "pregnant": True,
        "weeks": 26,
        "findings": ["swollen feet", "headache"],
        "risk": "high",
        "summary": "26 weeks pregnant with swelling and headache",
        "reply": "Saved. Please take her to the PHC today.",
    }
).decode()


def test_asha_visit_creates_woman_and_urgent_task(api):
    worker = api.login("9000000003")
    api.c.groq.replies.append(VISIT)
    visit = api.client.post(
        "/v1/asha/visits", data={"text": "Sunita ward 4, 6 months pregnant, feet swollen, headache"}, headers=worker
    ).json()
    assert visit["risk"] == "high" and visit["reply"].startswith("Saved")
    coordinator = api.login("9000000001")
    desk = api.client.get("/v1/coordinator/tasks", headers=coordinator).json()["tasks"]
    assert desk[0]["kind"] == "asha_visit" and desk[0]["priority"] == "critical"
    assert desk[0]["patient"]["name"] == "Sunita"
    response = api.client.patch(
        f"/v1/coordinator/tasks/{desk[0]['id']}", json={"status": "in_progress"}, headers=coordinator
    )
    assert response.status_code == 200
    assert response.json()["assigned_name"] == "Coordinator"


def test_same_woman_is_reused_on_next_visit(api):
    worker = api.login("9000000003")
    api.c.groq.replies += [VISIT, VISIT]
    first = api.client.post("/v1/asha/visits", data={"text": "visit one"}, headers=worker).json()
    second = api.client.post("/v1/asha/visits", data={"text": "visit two"}, headers=worker).json()
    assert first["patient_id"] == second["patient_id"]
    assert len(api.client.get("/v1/asha/visits", headers=worker).json()) == 2


def test_patients_cannot_use_asha_desk(api):
    assert api.client.get("/v1/asha/visits", headers=api.login()).status_code == 403
