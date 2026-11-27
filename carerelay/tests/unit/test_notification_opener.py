from carerelay.notifications.renderer import SAFE_OPENERS


def test_notification_opener_is_generic() -> None:
    assert "CARE RELAY" in " ".join(SAFE_OPENERS)
