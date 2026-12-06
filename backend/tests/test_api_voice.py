import json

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
