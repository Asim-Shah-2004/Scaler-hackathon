from carerelay.conversation.readback import is_positive_confirmation


def test_readback_accepts_affirmative() -> None:
    assert is_positive_confirmation("haan sahi hai")
