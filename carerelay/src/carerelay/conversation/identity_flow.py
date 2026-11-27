from carerelay.conversation.states import CallSessionState, ConversationState
from carerelay.voice.phrasebank import Phrasebank

_WRONG_WORDS = ("wrong", "galat", "nahi hun", "someone else", "koi aur")


def handle_identity_turn(
    session: CallSessionState, text: str, phrasebank: Phrasebank
) -> tuple[ConversationState, str, bool]:
    low = text.lower()
    if any(w in low for w in _WRONG_WORDS):
        session.identity_verified = False
        session.state = ConversationState.NEUTRAL_CALLBACK
        return ConversationState.NEUTRAL_CALLBACK, phrasebank.get("wrong_recipient", session.language).text, True
    session.identity_verified = True
    session.confirmed_slots.append("identity")
    session.state = ConversationState.CONSENT
    return ConversationState.CONSENT, phrasebank.get("consent_prompt", session.language).text, False


def identity_prompt() -> str:
    return "Kripya apna naam ya dobara batayein taaki identity verify ho sake."
