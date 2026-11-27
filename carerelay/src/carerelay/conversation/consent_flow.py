from carerelay.conversation.states import CallSessionState, ConversationState

_YES_TOKENS = ("haan", "yes", "ha", "ji", "theek hai", "ok", "sahmat")
_NO_TOKENS = ("nahi", "no", "na", "mat", "band karo", "opt out")


def parse_consent_utterance(text: str) -> bool | None:
    low = text.lower().strip()
    if not low:
        return None
    last_yes = max((low.rfind(t) for t in _YES_TOKENS if t in low), default=-1)
    last_no = max((low.rfind(t) for t in _NO_TOKENS if t in low), default=-1)
    if last_yes == -1 and last_no == -1:
        return None
    return last_yes > last_no


def consent_from_text(text: str) -> bool:
    return parse_consent_utterance(text) is True


def handle_consent_turn(session: CallSessionState, text: str) -> tuple[ConversationState, str]:
    decision = parse_consent_utterance(text)
    if decision is True:
        session.consent_granted = True
        session.confirmed_slots.append("consent")
        session.state = ConversationState.CONCERN_CAPTURE
        return ConversationState.CONCERN_CAPTURE, "Dhanyawad. Ab aap apni health concern bata sakti hain."
    if decision is False:
        session.consent_granted = False
        session.state = ConversationState.OPT_OUT
        return ConversationState.OPT_OUT, "Theek hai, hum kuch record nahi karenge. Dhanyawad."
    return ConversationState.CONSENT, "Kripya haan ya na mein batayein, kya hum record kar sakte hain?"
