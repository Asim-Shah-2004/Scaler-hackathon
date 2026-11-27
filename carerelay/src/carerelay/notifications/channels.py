from carerelay.notifications.renderer import render_safe_notification


def render_sms() -> str:
    return render_safe_notification()


def render_whatsapp() -> str:
    return render_safe_notification()
