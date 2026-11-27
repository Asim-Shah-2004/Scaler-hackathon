from app.agent import prompt
from app.voice.languages import resolve

HOME = {
    "pending_cards": [{"id": "crd_1", "type": "concern", "lines": [{"k": "concern", "v": "pain"}]}],
    "appointments": [],
    "reminders": [{"title": "Iron", "times": ["21:00"]}],
    "cycle": {"logged": 0, "status": "empty"},
}


def test_context_lists_pending_cards_and_nearby_facilities():
    context = prompt.build_context({"id": "u", "city": "Patna"}, HOME)
    assert context["pending_cards"][0]["card_id"] == "crd_1"
    assert context["nearby_facilities"][0]["facility_id"].startswith("fac_patna")


def test_system_prompt_names_language_and_safe_helplines():
    text = prompt.system_prompt(resolve("ta-IN"), {"today": "2026-11-28"})
    assert "Reply only in Tamil" in text and "14416" in text and "###" in text


def test_history_is_ordered_by_timestamp():
    messages = [{"role": "assistant", "text": "b", "ts": 2}, {"role": "user", "text": "a", "ts": 1}]
    assert [m["content"] for m in prompt.history(messages)] == ["a", "b"]
