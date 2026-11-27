from carerelay.domain.consent import ConsentScope


def test_consent_scopes_exist() -> None:
    assert ConsentScope.RECORD.value == "record"
