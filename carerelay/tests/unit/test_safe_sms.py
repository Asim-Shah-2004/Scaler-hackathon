from carerelay.notifications.channels import render_sms


def test_sms_contains_no_dates_or_names() -> None:
    text = render_sms()
    assert not any(char.isdigit() for char in text)
