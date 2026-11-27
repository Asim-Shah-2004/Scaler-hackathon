from carerelay.notifications.renderer import render_safe_notification


def test_safe_renderer_has_generic_text() -> None:
    text = render_safe_notification()
    assert "CARE RELAY" in text
