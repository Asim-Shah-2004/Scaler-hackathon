from carerelay.conversation.identity_flow import identity_prompt


def test_identity_prompt_is_neutral() -> None:
    assert "condition" not in identity_prompt().lower()
