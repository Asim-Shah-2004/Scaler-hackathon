from app.agent import fastpath


def test_detects_short_hindi_and_english_yes_no():
    assert fastpath.intent("हाँ जी।", "hi-IN") == "yes"
    assert fastpath.intent("Theek hai", "hi-IN") == "yes"
    assert fastpath.intent("nahi", "hi-IN") == "no"
    assert fastpath.intent("Yes!", "en-IN") == "yes"


def test_longer_or_unsupported_language_goes_to_model():
    assert fastpath.intent("haan lekin time badal do shaam ko", "hi-IN") is None
    assert fastpath.intent("ஆம்", "ta-IN") is None


def test_yes_no_in_every_supported_language():
    from app.voice.languages import LANGUAGES

    samples = {
        "bn-IN": "হ্যাঁ",
        "ta-IN": "சரி",
        "te-IN": "అవును",
        "kn-IN": "ಹೌದು",
        "ml-IN": "അതെ",
        "gu-IN": "હા",
        "pa-IN": "ਹਾਂ",
        "od-IN": "ହଁ",
        "mr-IN": "हो",
    }
    for code, word in samples.items():
        assert fastpath.intent(word, code) == "yes", code
    assert set(fastpath.REPLIES) == set(LANGUAGES)


def test_first_run_greeting_for_every_language():
    from app.voice.greetings import FIRST_RUN
    from app.voice.languages import LANGUAGES

    assert set(FIRST_RUN) == set(LANGUAGES)
