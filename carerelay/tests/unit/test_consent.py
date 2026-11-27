from carerelay.conversation.consent_flow import consent_from_text


def test_consent_no_is_revoked() -> None:
    assert not consent_from_text("nahi")
