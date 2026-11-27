from app.agent import fastpath


def test_detects_short_hindi_and_english_yes_no():
    assert fastpath.intent("हाँ जी।", "hi-IN") == "yes"
    assert fastpath.intent("Theek hai", "hi-IN") == "yes"
    assert fastpath.intent("nahi", "hi-IN") == "no"
    assert fastpath.intent("Yes!", "en-IN") == "yes"


def test_longer_or_unsupported_language_goes_to_model():
    assert fastpath.intent("haan lekin time badal do shaam ko", "hi-IN") is None
    assert fastpath.intent("ஆம்", "ta-IN") is None
