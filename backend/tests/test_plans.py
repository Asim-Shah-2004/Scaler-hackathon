import json

from tests.test_whatsapp_documents import PDF

PLAN = (
    json.dumps(
        {
            "actions": [
                {
                    "type": "run_plan",
                    "goal": "Low iron and tiredness",
                    "concern": "Tired and breathless for a month",
                    "visit_specialty": "gynaecology",
                    "visit_reason": "Haemoglobin check",
                    "reminders": [{"title": "Iron tablet", "times": ["21:00"], "kind": "medicine"}],
                    "meal_goal": "iron",
                    "doctor_message": "Please check my haemoglobin.",
                }
            ]
        }
    )
    + "###Done. Everything is set up."
)


def plan_of(events):
    return next(e["action"]["plan"] for e in events if e["type"] == "ui" and e["action"]["type"] == "show_plan")


def test_one_request_runs_every_part_of_the_plan(api):
    api.c.groq.replies.append(PLAN)
    headers = api.login()
    plan = plan_of(api.turn(headers, text="Do all of it for my low iron"))
    kinds = [step["kind"] for step in plan["steps"]]
    assert kinds == ["concern", "visit", "reminder", "meal", "message", "whatsapp"]
    assert plan["steps"][-1]["status"] == "skipped"
    home = api.client.get("/v1/home", headers=headers).json()
    assert len(home["appointments"]) == 1
    assert any(r["title"] == "Iron tablet" for r in home["reminders"])


def test_plan_pdf_is_stored_and_rejects_other_files(api):
    api.c.groq.replies.append(PLAN)
    headers = api.login()
    plan = plan_of(api.turn(headers, text="Do all of it for my low iron"))
    url = f"/v1/me/plans/{plan['id']}/pdf"
    bad = api.client.put(url, headers=headers, files={"pdf": ("x.pdf", b"nope", "application/pdf")})
    assert bad.status_code == 415
    ok = api.client.put(url, headers=headers, files={"pdf": ("plan.pdf", PDF, "application/pdf")})
    assert ok.status_code == 200
    other = api.login("+919811111111")
    assert api.client.put(url, headers=other, files={"pdf": ("plan.pdf", PDF, "application/pdf")}).status_code == 404


def test_health_topic_opens_insight_with_sourced_numbers(api):
    api.c.groq.replies.append('{"actions":[]}###Anaemia is common.')
    headers = api.login()
    events = api.turn(headers, text="Tell me about anaemia")
    insight = next(e["action"] for e in events if e["type"] == "ui")
    assert insight["type"] == "show_insight" and insight["topic"] == "anaemia"
    assert all(stat["source"] for stat in insight["stats"]) and len(insight["steps"]) == 3


def test_plan_reply_never_says_booked(api):
    api.c.groq.replies.append(PLAN.replace("Done. Everything is set up.", "Your visit is booked and confirmed."))
    events = api.turn(api.login(), text="Do all of it for my low iron")
    spoken = " ".join(e["text"] for e in events if e["type"] == "text")
    assert "booked" not in spoken and "requested" in spoken


def test_glance_opens_in_voice_and_open_it_goes_to_page(api):
    headers = api.login()
    api.c.groq.replies.append("{}###Here they are.")
    events = api.turn(headers, text="Show my reminders", screen="voice")
    glance = next(e["action"] for e in events if e["type"] == "ui")
    assert glance["type"] == "show_glance" and glance["kind"] == "reminders" and glance["screen"] == "reminders"
    api.c.groq.replies.append("{}###Opening it.")
    events = api.turn(headers, text="Open it", screen="voice", glance="reminders")
    assert next(e["action"] for e in events if e["type"] == "ui") == {"type": "navigate", "screen": "reminders"}
