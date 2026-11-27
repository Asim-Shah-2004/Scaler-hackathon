from carerelay.notifications.channels import render_sms


def test_notification_is_privacy_safe() -> None:
    forbidden = ("+91", "@", "doctor", "hospital", "facility")
    text = render_sms()
    assert not any(marker in text.lower() for marker in forbidden)
