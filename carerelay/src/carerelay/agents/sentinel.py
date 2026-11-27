RED_FLAGS = ("chest pain", "severe bleeding", "cannot breathe", "unconscious")


def requires_human_handoff(text: str) -> bool:
    lowered = text.lower()
    return any(flag in lowered for flag in RED_FLAGS)
