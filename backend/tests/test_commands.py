import pytest

from app.agent import commands


def kinds(text):
    return [action.model_dump(exclude_none=action.type == "navigate") for action in commands.detect(text)]


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Change the app language to Hindi", {"type": "set_language", "language": "hi-IN"}),
        ("हिंदी में बात करो", {"type": "set_language", "language": "hi-IN"}),
        ("switch to Tamil", {"type": "set_language", "language": "ta-IN"}),
        ("app ki bhasha marathi kar do", {"type": "set_language", "language": "mr-IN"}),
        ("open my visits", {"type": "navigate", "screen": "visits"}),
        ("मेरे रिमाइंडर दिखाओ", {"type": "navigate", "screen": "reminders"}),
        ("show nearby clinics", {"type": "navigate", "screen": "clinics"}),
        ("cycle kholo", {"type": "navigate", "screen": "cycle"}),
        ("take me home", {"type": "navigate", "screen": "home"}),
        ("open settings", {"type": "navigate", "screen": "profile"}),
        ("turn on discreet mode", {"type": "set_discreet", "on": True}),
        ("डिस्क्रीट मोड बंद करो", {"type": "set_discreet", "on": False}),
        ("start the tour", {"type": "start_tour"}),
        ("okay bye", {"type": "end_conversation"}),
    ],
)
def test_detects_app_commands(text, expected):
    assert kinds(text) == [expected]


@pytest.mark.parametrize(
    "text",
    [
        "My period started today",
        "I have very painful periods for three months",
        "Book a gynaecologist appointment tomorrow at 11",
        "Remind me to take iron at 9 pm",
        "I speak Hindi at home but my husband speaks Tamil and we argue about money a lot every evening",
    ],
)
def test_health_requests_are_not_commands(text):
    assert kinds(text) == []
