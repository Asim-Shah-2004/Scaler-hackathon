from carerelay.notifications.renderer import render_safe_notification


def test_safe_output_has_no_address_markers() -> None:
    text = render_safe_notification()
    assert "@" not in text
