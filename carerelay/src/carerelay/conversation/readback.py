from carerelay.conversation.states import CallSessionState, ConversationState

_YES = ("haan", "yes", "ha", "sahi", "correct", "ji")
_NO = ("nahi", "no", "galat", "nahin")


def handle_readback_turn(session: CallSessionState, text: str) -> tuple[ConversationState, str]:
    low = text.lower().strip()
    if any(t in low.split() for t in _YES) and not any(t in low.split() for t in _NO):
        session.concern_confirmed = True
        session.confirmed_slots.append("concern")
        session.state = ConversationState.BARRIER_CAPTURE
        return ConversationState.BARRIER_CAPTURE, "Aapko clinic jaane mein koi dikkat hai jaise transport ya kharch?"
    old = session.concern_text
    cleaned = low.replace("nahi", "").replace("no", "").strip()
    if cleaned:
        session.concern_text = cleaned
        session.correction_diffs.append({"slot": "concern", "old": old, "new": cleaned})
        return ConversationState.CONCERN_READBACK, f"Sudhaar ke baad: {cleaned}. Kya ab sahi hai?"
    return ConversationState.CONCERN_READBACK, "Kripya apni samasya dobara batayein."


def is_positive_confirmation(text: str) -> bool:
    low = text.lower().strip()
    return any(token in low.split() for token in _YES) and not any(token in low.split() for token in _NO)
