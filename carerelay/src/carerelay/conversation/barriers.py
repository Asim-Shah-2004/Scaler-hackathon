from carerelay.conversation.states import CallSessionState, ConversationState

BARRIER_KEYWORDS: dict[str, tuple[str, ...]] = {
    "transport": ("bus", "auto", "gaadi", "dur", "transport", "travel", "jaana mushkil"),
    "family_responsibilities": ("bachhe", "ghar", "family", "sasural", "akele"),
    "work": ("kaam", "naukri", "chutti", "work", "office", "majduri"),
    "cost": ("paise", "kharch", "fees", "cost", "money", "mehnga"),
}


def extract_barrier(text: str) -> str:
    low = text.lower()
    for category, words in BARRIER_KEYWORDS.items():
        if any(w in low for w in words):
            return category
    return "other"


def classify_barrier(text: str) -> str:
    return extract_barrier(text)


def handle_barrier_turn(session: CallSessionState, text: str) -> tuple[ConversationState, str]:
    session.barrier_category = extract_barrier(text)
    session.confirmed_slots.append("barrier")
    session.state = ConversationState.CALLBACK_CAPTURE
    return ConversationState.CALLBACK_CAPTURE, "Aapko kis samay call karna sahi rahega?"


def handle_callback_turn(session: CallSessionState, text: str) -> tuple[ConversationState, str]:
    session.callback_window = text.strip() or "10:00-12:00"
    session.confirmed_slots.append("callback")
    session.state = ConversationState.CASE_CREATED
    return ConversationState.CASE_CREATED, "Dhanyawad. Aapka case coordinator ke paas bhej diya gaya hai."
