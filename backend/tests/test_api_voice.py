import json

import pytest

from tests.fakes import reply

CONCERN = reply(
    "मैंने समझा, आपको पीरियड्स में बहुत दर्द है। क्या मैं इसे सेव करूँ?",
    {
        "type": "log_concern",
        "summary": "Painful periods",
        "symptoms": ["pain"],
        "severity": 4,
        "specialty": "gynaecology",
    },
    {"type": "record_barrier", "barrier": "childcare", "note": "kids at home"},
)

BOOKING = reply(
    "कल सुबह 11 बजे गायनेकोलॉजिस्ट से वीडियो कॉल रख दूँ?",
    {"type": "book_appointment", "specialty": "gynaecology", "preferred_time": "11:00", "mode": "teleconsult"},
)

NOTED = reply(
    "ठीक है, मैंने नोट कर लिया।",
    {"type": "log_concern", "summary": "Painful periods", "severity": 4, "specialty": "gynaecology"},
)


def types(events):
    return [event["type"] for event in events]


def test_audio_turn_streams_transcript_text_audio_cards(api):
    api.c.groq.replies.append(NOTED)
    headers = api.login()
    events = api.turn(headers, audio=b"\x1a\x45\xdf\xa3fake")
    assert events[0] == {"type": "transcript", "text": "मुझे बहुत दर्द है", "ms": events[0]["ms"]}
    assert types(events).count("card") == 1
    assert "audio" in types(events) and events[-1]["type"] == "done"
    texts = [e["text"] for e in events if e["type"] == "text"]
    assert all("###" not in t for t in texts)


def test_yes_to_an_offer_books_without_a_second_question(api):
    api.c.groq.replies += [BOOKING, BOOKING]
    headers = api.login()
    first = api.turn(headers, text="doctor se milna hai")
    events = api.turn(headers, text="हाँ")
    confirmed = [e["card"] for e in events if e["type"] == "card"]
    assert "card" not in types(first)
    assert [c["status"] for c in confirmed] == ["confirmed"]
    home = api.client.get("/v1/home", headers=headers).json()
    assert len(home["appointments"]) == 1


def test_emergency_is_raised_before_model(api):
    api.c.groq.replies.append(reply("कृपया 108 पर कॉल करें।", {"type": "emergency", "reason": "x"}))
    headers = api.login()
    events = api.turn(headers, text="I am pregnant and bleeding heavily")
    cards = [e["card"] for e in events if e["type"] == "card"]
    assert types(events)[1] == "card" and len(cards) == 1
    assert cards[0]["helplines"][0]["number"] in {"102", "108"}


def test_profile_update_applies_immediately(api):
    api.c.groq.replies.append(
        reply("नमस्ते सुनीता।", {"type": "update_profile", "name": "Sunita", "city": "Pune", "age": 29})
    )
    headers = api.login()
    events = api.turn(headers, text="mera naam Sunita hai, Pune")
    assert {"type": "profile", "profile": {"name": "Sunita", "age": 29, "city": "Pune"}} in events
    assert api.client.get("/v1/me", headers=headers).json()["city"] == "Pune"


def test_prompt_contains_pending_cards_and_language(api):
    api.c.groq.replies += [BOOKING, reply("ठीक है।")]
    headers = api.login()
    api.turn(headers, text="dard")
    api.turn(headers, text="kal subah appointment chahiye")
    system = api.c.groq.payloads[1]["messages"][0]["content"]
    assert "Reply only in Hindi" in system and "pending_cards" in system and "current_screen" in system


def test_turn_requires_input(api):
    headers = api.login()
    response = api.client.post("/v1/voice/turn", data={"language": "hi-IN"}, headers=headers)
    assert response.status_code == 422


def test_greeting_text_and_audio_are_public(api):
    assert "सखी" in api.client.get("/v1/voice/greeting/text?language=hi-IN").json()["text"]
    audio = api.client.get("/v1/voice/greeting?language=ta-IN")
    assert audio.status_code == 200 and audio.headers["content-type"] == "audio/mpeg"


def test_transcribe_returns_text(api):
    headers = api.login()
    files = {"audio": ("n.webm", b"abc", "audio/webm")}
    assert api.client.post("/v1/voice/transcribe", files=files, headers=headers).json() == {"text": "मुझे बहुत दर्द है"}


def test_offer_in_words_shows_no_card(api):
    api.c.groq.replies.append(CONCERN)
    events = api.turn(api.login(), text="dard")
    assert "card" not in types(events)


def test_agreed_concern_is_saved_without_second_question(api):
    api.c.groq.replies.append(NOTED)
    events = api.turn(api.login(), text="haan note kar lo")
    cards = [e["card"] for e in events if e["type"] == "card"]
    assert [c["status"] for c in cards] == ["confirmed"]


def test_same_card_is_not_shown_twice(api):
    api.c.groq.replies += [NOTED, NOTED]
    headers = api.login()
    api.turn(headers, text="note kar lo")
    events = api.turn(headers, text="note kar lo")
    assert "card" not in types(events)


def test_model_without_format_still_speaks(api):
    api.c.groq.replies.append("Bas aaram kijiye.")
    events = api.turn(api.login(), text="hello")
    assert [e["text"] for e in events if e["type"] == "text"] == ["Bas aaram kijiye."]


def test_voice_turns_are_rate_limited(api, monkeypatch):
    from app.api import deps
    from app.core.ratelimit import TokenBucket

    monkeypatch.setattr(deps, "VOICE_LIMIT", TokenBucket(capacity=1, refill_per_second=0))
    headers = api.login()
    api.c.groq.replies.append(reply("ठीक है।"))
    api.turn(headers, text="hello")
    response = api.client.post("/v1/voice/turn", data={"text": "again"}, headers=headers)
    assert response.status_code == 429


def test_chat_turns_can_skip_speech(api):
    api.c.groq.replies.append(reply("ठीक है।"))
    response = api.client.post(
        "/v1/voice/turn", data={"text": "hi", "speak": "false", "language": "hi-IN"}, headers=api.login()
    )
    audio = [line for line in response.text.splitlines() if '"type":"audio"' in line]
    assert audio and all('"data":null' in line for line in audio)


def ui_events(events):
    return [e["action"] for e in events if e["type"] == "ui"]


def test_language_command_switches_profile_and_reply_language(api):
    api.c.groq.replies.append(reply("ठीक है, अब हिंदी में बात करेंगे।"))
    headers = api.login()
    events = api.turn(headers, text="Change the app language to Hindi")
    assert ui_events(events) == [{"type": "set_language", "language": "hi-IN", "switched_from": "en-IN"}]
    assert events.index(next(e for e in events if e["type"] == "ui")) == 1
    assert api.client.get("/v1/me", headers=headers).json()["language"] == "hi-IN"
    system = api.c.groq.payloads[0]["messages"][0]["content"]
    assert "Reply only in Hindi" in system and "done_just_now_because_she_asked" in system


def test_navigation_from_model_is_applied_once(api):
    api.c.groq.replies.append(reply("Here are your visits.", {"type": "navigate", "screen": "visits"}))
    events = api.turn(api.login(), text="open my visits")
    assert ui_events(events) == [{"type": "navigate", "screen": "visits"}]


def test_model_can_drive_settings_the_matcher_missed(api):
    api.c.groq.replies.append(reply("Done, discreet mode is on.", {"type": "set_discreet", "on": True}))
    headers = api.login()
    events = api.turn(headers, text="please hide health words on my phone")
    assert ui_events(events) == [{"type": "set_discreet", "on": True}]
    assert api.client.get("/v1/me", headers=headers).json()["discreet"] is True


def test_screen_context_reaches_the_model(api):
    api.c.groq.replies.append(reply("You have no visits yet."))
    headers = api.login()
    api.client.post(
        "/v1/voice/turn", data={"text": "what is here", "screen": "visits", "speak": "false"}, headers=headers
    )
    assert '"current_screen":"visits"' in api.c.groq.payloads[0]["messages"][0]["content"]


def test_reply_without_words_still_confirms_what_was_saved(api):
    api.c.groq.replies.append(
        '{"actions":[{"type":"set_reminder","title":"Iron","times":["21:00"],"agreed":true}]}\n###\n"}'
    )
    events = api.turn(api.login(), text="remind me iron 9 pm")
    assert [e["card"]["status"] for e in events if e["type"] == "card"] == ["confirmed"]
    assert any(e["type"] == "text" for e in events)


def test_empty_reply_offers_recovery(api):
    api.c.groq.replies.append('{"actions":[]}\n###\n"}')
    events = api.turn(api.login(), text="hello")
    error = next(event for event in events if event["type"] == "error")
    assert error["code"] == "llm_unavailable"
    assert "busy" not in error["message"].lower()


def test_cycle_controls_use_selected_date_without_the_language_model(api):
    headers = api.login()
    context = {
        "screen": "chat",
        "underlying_screen": "cycle",
        "cycle_day": "2026-09-04",
        "cycle_panel": "diary",
        "language": "en-IN",
        "speak": "false",
    }

    def command(text, **updates):
        response = api.client.post("/v1/voice/turn", headers=headers, data={**context, **updates, "text": text})
        return [json.loads(line) for line in response.text.splitlines()]

    assert "chat" in next(event["text"] for event in command("Which screen am I on?") if event["type"] == "text")
    [pick] = ui_events(command("Click on the 12th"))
    assert pick["day"] == "2026-09-12"
    [month] = ui_events(command("Show me the next month"))
    assert month["month"] == "next"
    [draft] = ui_events(command("Add cramps and 7 hours of sleep", cycle_day="2026-09-12"))
    assert draft["draft"] == {"symptoms": ["cramps"], "sleep_hours": 7.0}
    assert draft["day"] == "2026-09-12"
    [period] = ui_events(command("Change flow to heavy and pain to 4", cycle_panel="calendar", cycle_editing="true"))
    assert period == {"type": "open_period_log", "flow": "heavy", "pain": 4}
    [save] = ui_events(command("Save this entry"))
    assert save["submit"] is True
    assert api.c.groq.payloads == []
    assert api.client.get("/v1/cycle/days", headers=headers).json() == []


def test_model_cannot_submit_the_open_cycle_editor(api):
    api.c.groq.replies.append(reply("Review your draft first.", {"type": "open_cycle_view", "submit": True}))
    assert not ui_events(api.turn(api.login(), text="What should I do with my diary?"))


def test_feature_tour_and_meals_work_from_the_voice_screen(api):
    headers = api.login()

    def command(text, **updates):
        data = {"text": text, "screen": "voice", "underlying_screen": "home", "language": "en-IN", "speak": "false"}
        response = api.client.post("/v1/voice/turn", headers=headers, data={**data, **updates})
        return ui_events([json.loads(line) for line in response.text.splitlines()])

    assert command("What can I do in this app?") == [{"type": "navigate", "screen": "chat", "tour": "start"}]
    assert command("Next feature", screen="chat", touring="true") == [
        {"type": "navigate", "screen": "chat", "tour": "next"}
    ]
    assert command("Find a clinic") == [{"type": "navigate", "screen": "clinics"}]
    api.c.groq.replies.append(reply("I opened the second clinic."))
    assert command("Open the second clinic", screen="clinics") == [{"type": "open_provider_details", "index": 1}]
    assert command("Open report analysis") == [{"type": "open_document_review"}]
    assert command("Show vegan lunch", underlying_screen="nutrition") == [
        {"type": "navigate", "screen": "nutrition", "meal": "lunch", "diet": "vegan"}
    ]
    assert command("Set launch to two portions", underlying_screen="nutrition") == [
        {"type": "navigate", "screen": "nutrition", "meal": "lunch", "portions": 2.0}
    ]
    assert len(api.c.groq.payloads) == 1


def test_voice_setup_tour_follows_the_visible_step_without_repeating_an_intro(api):
    headers = api.login()

    def command(text, **updates):
        data = {"text": text, "screen": "chat", "language": "en-IN", "speak": "false", **updates}
        response = api.client.post("/v1/voice/turn", headers=headers, data=data)
        assert response.status_code == 200
        events = [json.loads(line) for line in response.text.splitlines()]
        assert not [event for event in events if event["type"] == "text"]
        return ui_events(events)

    assert command("Yes give the tour", screen="voice", voice_setup="true") == [
        {"type": "navigate", "screen": "chat", "tour": "start"}
    ]
    assert command(
        "Yes I'm ready, go to next", touring="true", tour_step=1, tour_total=12, tour_feature="feature-cycle"
    ) == [{"type": "navigate", "screen": "chat", "tour": "next"}]
    assert command("Go back", touring="true", tour_step=2, tour_total=12, tour_feature="feature-clinics") == [
        {"type": "navigate", "screen": "chat", "tour": "previous"}
    ]
    assert command("Next", touring="true", tour_step=12, tour_total=12, tour_feature="feature-care") == [
        {"type": "navigate", "screen": "chat", "tour": "end"}
    ]
    assert not api.c.groq.payloads


def test_sample_diary_requires_save_and_keeps_real_diary_unchanged(api):
    headers = api.login()
    events = api.turn(headers, "Fill 100 days of sample data into my cycle log")
    assert any(event["type"] == "ui" and event["action"].get("sample_days") == 100 for event in events)
    assert api.client.get("/v1/cycle/sample", headers=headers).json() == {"entries": []}
    assert api.client.put("/v1/cycle/sample", headers=headers, json={"days": 101}).status_code == 422
    preview = api.client.get("/v1/cycle/sample?days=100", headers=headers).json()
    assert api.client.get("/v1/cycle/sample", headers=headers).json() == {"entries": []}
    saved = api.client.put("/v1/cycle/sample", headers=headers, json={"days": 100}).json()
    assert saved == preview
    assert len({entry["day"] for entry in saved["entries"]}) == 100
    assert api.client.get("/v1/cycle/sample", headers=headers).json() == saved
    assert api.client.get("/v1/cycle/days", headers=headers).json() == []
    assert api.client.get("/v1/cycle/sample", headers=api.login("+919876543211")).json() == {"entries": []}


def test_reminder_prefill_does_not_schedule_until_saved(api):
    headers = api.login()
    events = api.turn(headers, "Remind me to bring my report tomorrow at 7 pm")
    action = next(event["action"] for event in events if event["type"] == "ui")
    assert action["screen"] == "reminders"
    assert action["reminder_title"] == "bring my report"
    assert action["reminder_time"] == "19:00"
    assert api.client.get("/v1/home", headers=headers).json()["reminders"] == []
    assert (
        api.client.post(
            "/v1/reminders",
            headers=headers,
            json={"title": action["reminder_title"], "day": action["reminder_day"], "time": action["reminder_time"]},
        ).status_code
        == 201
    )
    assert len(api.client.get("/v1/home", headers=headers).json()["reminders"]) == 1


def test_private_cycle_word_works_only_for_the_owner(api):
    headers = api.login()
    response = api.client.patch(
        "/v1/me",
        headers=headers,
        json={"gender": "female", "period_alias": "Moon Notes", "profile_preferences": ["I prefer short answers"]},
    )
    assert response.status_code == 200
    [action] = ui_events(api.turn(headers, "open Moon Notes"))
    assert action["type"] == "open_cycle_view"
    assert action["panel"] == "calendar"
    stranger = api.login("+919876543211")
    assert api.client.get("/v1/me", headers=stranger).json()["period_alias"] is None
    api.c.groq.replies.append(reply("Tell me which tool you want to open."))
    assert not ui_events(api.turn(stranger, "open Moon Notes"))
    assert api.client.delete("/v1/me/data", headers=headers).status_code == 200
    assert api.client.get("/v1/me", headers=headers).json()["period_alias"] == ""


def test_voice_welcome_keeps_profile_optional_and_hands_off_to_chat(api):
    import json

    headers = api.login()
    context = {"voice_setup": "true", "screen": "voice", "language": "en-IN", "speak": "false"}
    api.c.groq.replies.append(
        reply(
            "I can wait. Tell me when you are ready.",
            {"type": "complete_voice_setup"},
            {"type": "navigate", "screen": "visits"},
        )
    )
    no = api.client.post("/v1/voice/turn", headers=headers, data={**context, "text": "I'm not ready."})
    assert not ui_events([json.loads(line) for line in no.text.splitlines()])
    assert api.client.get("/v1/me", headers=headers).json()["onboarded"] is False
    result = api.client.post("/v1/voice/turn", headers=headers, data={**context, "text": "I’m ready."})
    events = [json.loads(line) for line in result.text.splitlines()]
    assert ui_events(events) == [{"type": "navigate", "screen": "chat"}]
    assert any(event["type"] == "text" for event in events)
    assert api.client.get("/v1/me", headers=headers).json()["onboarded"] is True


def test_voice_welcome_model_hands_off_when_user_asks_to_enter(api):
    import json

    headers = api.login()
    context = {"voice_setup": "true", "screen": "voice", "language": "en-IN", "speak": "false"}
    api.c.groq.replies.append(reply("I'm right here with you.", {"type": "complete_voice_setup"}))
    result = api.client.post(
        "/v1/voice/turn",
        headers=headers,
        data={**context, "text": "That’s everything I wanted to share. I’m good to go."},
    )
    events = [json.loads(line) for line in result.text.splitlines()]
    assert ui_events(events) == [{"type": "navigate", "screen": "chat"}]
    assert api.client.get("/v1/me", headers=headers).json()["onboarded"] is True


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Open my reminders", {"type": "navigate", "screen": "reminders"}),
        ("Open the calendar", {"type": "open_cycle_view", "panel": "calendar"}),
        ("Show me nearby clinics", {"type": "navigate", "screen": "clinics"}),
        ("Open watch data", {"type": "navigate", "screen": "watch"}),
        ("Open the 3D body map", {"type": "show_body_map"}),
    ],
)
def test_voice_welcome_opens_requested_screen_before_reply(api, text, expected):
    headers = api.login()
    result = api.client.post(
        "/v1/voice/turn",
        headers=headers,
        data={"voice_setup": "true", "screen": "voice", "underlying_screen": "home", "language": "en-IN", "text": text},
    )
    assert result.status_code == 200
    events = [json.loads(line) for line in result.text.splitlines()]
    assert [{key: value for key, value in action.items() if value is not None} for action in ui_events(events)] == [
        expected
    ]
    assert types(events).index("ui") < types(events).index("text")


def test_voice_welcome_opens_screen_from_model_action(api):
    headers = api.login()
    api.c.groq.replies.append(reply("Here are your visits.", {"type": "navigate", "screen": "visits"}))
    result = api.client.post(
        "/v1/voice/turn",
        headers=headers,
        data={
            "voice_setup": "true",
            "screen": "voice",
            "underlying_screen": "home",
            "language": "en-IN",
            "text": "Could you bring up the page where my upcoming consultations are kept?",
        },
    )
    assert result.status_code == 200
    assert ui_events([json.loads(line) for line in result.text.splitlines()]) == [
        {"type": "navigate", "screen": "visits"}
    ]


def test_rename_reminder_through_voice_preserves_schedule(api):
    from datetime import timedelta

    from app.core.clock import today

    headers = api.login()
    created = api.client.post(
        "/v1/reminders",
        headers=headers,
        json={"title": "Morning tablets", "day": (today() + timedelta(days=1)).isoformat(), "time": "09:00"},
    ).json()
    events = api.turn(headers, text="Rename the reminder Morning tablets to Breakfast medication")
    assert ui_events(events) == [{"type": "navigate", "screen": "reminders"}]
    reminder = next(
        item for item in api.client.get("/v1/home", headers=headers).json()["reminders"] if item["id"] == created["id"]
    )
    assert reminder == {**created, "title": "Breakfast medication"}
    renamed = api.client.patch(f"/v1/reminders/{created['id']}", headers=headers, json={"title": "Morning routine"})
    assert renamed.json() == {**created, "title": "Morning routine"}


def test_whatsapp_voice_drafts_only_provided_message(api):
    events = api.turn(api.login(), text="WhatsApp that doctor saying Can I book a visit next week?")
    assert ui_events(events) == [{"type": "draft_provider_message", "draft": "Can I book a visit next week?"}]


@pytest.mark.parametrize(
    ("text", "kind"),
    [
        ("Open the 3D anatomy of the human body", "show_body_map"),
        ("Open my WhatsApp", "open_whatsapp"),
        ("Please put this in a smaller window", "minimise_app"),
    ],
)
def test_direct_voice_actions(api, text, kind):
    assert [e["type"] for e in ui_events(api.turn(api.login(), text=text))] == [kind]


@pytest.mark.parametrize(("state", "phrase"), [("searching", "still running"), ("ready", "Willow Clinic")])
def test_follow_up_reports_directory_state_without_restarting(api, state, phrase):
    headers = api.login()
    search = {"directory": "clinic", "state": state, "count": 1, "names": ["Willow Clinic"]}
    result = api.client.post(
        "/v1/voice/turn",
        headers=headers,
        data={
            "screen": "voice",
            "language": "en-IN",
            "text": "What's the status?",
            "provider_search": json.dumps(search),
        },
    )
    events = [json.loads(line) for line in result.text.splitlines()]
    assert not ui_events(events)
    assert phrase in " ".join(e["text"] for e in events if e["type"] == "text")
    history = api.client.get("/v1/history", headers=headers).json()
    assert [entry["role"] for entry in history[-2:]] == ["user", "assistant"]


def test_recall_keeps_an_older_relevant_exchange_and_latest():
    from app.services.conversation import select_history

    rows = [
        {"role": "user", "text": "Please remember the clinic Willow on Tuesday"},
        {"role": "assistant", "text": "The Willow clinic is booked for Tuesday."},
        *({"role": "user", "text": f"Unrelated note {index}"} for index in range(20)),
    ]
    recalled = select_history(rows, "What did I say about Willow?")
    assert recalled[:2] == rows[:2]
    assert recalled[-16:] == rows[-16:]


def test_ordered_voice_plan_keeps_multiple_actions_of_same_type(api):
    headers = api.login("+919876543210")
    screens = ["visits", "reminders", "profile", "nutrition", "home"]
    api.c.groq.replies.append(
        reply("Here are the requested pages.", *[{"type": "navigate", "screen": screen} for screen in screens])
    )
    response = api.client.post(
        "/v1/voice/turn",
        headers=headers,
        data={
            "text": "Open visits then open reminders then open profile then open nutrition then go home",
            "speak": "false",
        },
    )
    events = [json.loads(line) for line in response.text.splitlines()]
    assert [e["action"]["screen"] for e in events if e["type"] == "ui"] == screens


def test_voice_document_edit_passes_the_current_document_to_the_model(api):
    headers = api.login("+919876543210")
    original = {
        "title": "Visit Prep",
        "sections": [{"heading": "Schedule", "columns": ["Time", "Item"], "rows": [["10:00", "Check in"]]}],
    }
    revised = {**original, "title": "Visit Questions"}
    api.c.groq.replies.append(json.dumps(revised))
    result = api.client.post(
        "/v1/voice/turn",
        headers=headers,
        data={
            "screen": "voice",
            "text": "Edit my document title",
            "document_draft": json.dumps(original),
            "speak": "false",
        },
    )
    events = [json.loads(line) for line in result.text.splitlines()]
    [action] = [e["action"] for e in events if e["type"] == "ui"]
    assert action["type"] == "draft_document"
    assert action["document"]["title"] == "Visit Questions"
    assert action["document"]["sections"][0]["rows"] == [["10:00", "Check in"]]
    assert any(
        "current_document_draft" in item["content"] and "Visit Prep" in item["content"]
        for item in api.c.groq.payloads[-1]["messages"]
    )


def test_prescription_statement_exposes_upload_affordance(api):
    headers = api.login("+919876543210")
    result = api.client.post(
        "/v1/voice/turn", headers=headers, data={"screen": "voice", "text": "I have a prescription paper"}
    )
    events = [json.loads(line) for line in result.text.splitlines()]
    assert [e["action"] for e in events if e["type"] == "ui"] == [
        {"type": "open_document_review", "upload_kind": "prescription"}
    ]


def test_sample_periods_are_saved_in_bulk(api):
    headers = api.login()
    events = api.turn(headers, "Add 4 sample periods to my cycle")
    assert any(event["type"] == "ui" and event["action"]["type"] == "open_cycle_view" for event in events)
    periods = api.client.get("/v1/home", headers=headers).json()["periods"]
    assert len(periods) == 4
    assert all(period["end_date"] > period["start_date"] for period in periods)


def test_sample_period_counts():
    from app.agent.commands import sample_period_count

    assert sample_period_count("log six months of sample cycles") == 6
    assert sample_period_count("Fill 100 days of sample data into my cycle log") is None


def test_new_chat_is_a_real_action():
    from app.agent.commands import detect

    assert [action.type for action in detect("start a new chat")] == ["new_chat"]


def test_discreet_question_is_not_a_command():
    from app.agent.commands import detect

    assert detect("is discreet mode on") == []
    assert [action.type for action in detect("turn on discreet mode")] == ["set_discreet"]


def test_tour_requests_are_detected():
    from app.agent.commands import detect

    assert [action.type for action in detect("give me a tour of the app")] == ["start_tour"]


def test_self_harm_phrases_raise_mental_health_line():
    from app.domain import safety

    flag = safety.detect("I feel very sad and don't want to live")
    assert flag and "mental_health" in flag.helplines


def test_close_body_map_goes_home_and_please_switches_language():
    from app.agent.commands import detect

    assert [(a.type, getattr(a, "screen", None)) for a in detect("close the body map")] == [("navigate", "home")]
    assert [a.type for a in detect("english please")] == ["set_language"]
