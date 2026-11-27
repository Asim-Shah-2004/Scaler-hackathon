from carerelay.notifications.channels import render_sms, render_whatsapp


def test_notifications_have_no_sensitive_terms() -> None:
    denylist = ("period", "pregnancy", "doctor", "clinic", "symptom")
    for text in (render_sms(), render_whatsapp()):
        assert not any(term in text.lower() for term in denylist)
