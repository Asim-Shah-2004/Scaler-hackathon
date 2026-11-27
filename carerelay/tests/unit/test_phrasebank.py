from carerelay.voice.phrasebank import Phrasebank


def test_phrasebank_supports_seven_languages() -> None:
    bank = Phrasebank()
    assert len(bank.supported_languages()) == 7
