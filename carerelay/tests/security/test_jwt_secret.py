from carerelay.config import get_settings


def test_secret_is_configured_as_setting() -> None:
    assert isinstance(get_settings().jwt_secret, str)
