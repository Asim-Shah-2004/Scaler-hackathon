from carerelay.conversation.barriers import handle_barrier_turn, handle_callback_turn
from carerelay.conversation.consent_flow import handle_consent_turn
from carerelay.conversation.faq import try_answer_faq
from carerelay.conversation.identity_flow import handle_identity_turn
from carerelay.conversation.readback import handle_readback_turn
from carerelay.conversation.states import CallSessionState, ConversationState
from carerelay.ledger.commitments import CommitmentLedger
from carerelay.ledger.truthgate import TruthGate
from carerelay.voice.phrasebank import Phrasebank

_HANDOFF_TRIGGERS = ("human", "coordinator", "insaan", "agent se baat")
_OPTOUT_TRIGGERS = ("stop calling", "band karo", "opt out", "mat karo")


class ConversationMachine:
    def __init__(self, phrasebank: Phrasebank, ledger: CommitmentLedger, gate: TruthGate) -> None:
        self.phrasebank = phrasebank
        self.ledger = ledger
        self.gate = gate

    def start(self, session: CallSessionState) -> str:
        session.state = ConversationState.IDENTITY_CHECK
        return self.phrasebank.get("opening", session.language).text

    def resume_brief(self, session: CallSessionState) -> str:
        confirmed = ", ".join(session.confirmed_slots) if session.confirmed_slots else "none"
        missing = self._next_missing(session)
        return f"Confirmed: {confirmed}. Next needed: {missing}."

    def _next_missing(self, session: CallSessionState) -> str:
        if not session.identity_verified:
            return "identity"
        if not session.consent_granted:
            return "consent"
        if not session.concern_confirmed:
            return "concern"
        if not session.barrier_category:
            return "barrier"
        return "callback_window" if not session.callback_window else "none"

    def step(self, session: CallSessionState, text: str) -> str:
        low = text.lower()
        if any(t in low for t in _OPTOUT_TRIGGERS):
            session.state = ConversationState.OPT_OUT
            return "Aapka opt-out record ho gaya hai. Dhanyawad."
        if any(t in low for t in _HANDOFF_TRIGGERS):
            session.state = ConversationState.HUMAN_HANDOFF
            return "Main aapko abhi coordinator se jod rahi hoon."
        faq = try_answer_faq(session.call_id, session.case_id, text, self.ledger, self.gate)
        if faq is not None:
            return faq
        return self._advance_state(session, text)

    def _advance_state(self, session: CallSessionState, text: str) -> str:
        st = session.state
        if st == ConversationState.IDENTITY_CHECK:
            return handle_identity_turn(session, text, self.phrasebank)[1]
        if st == ConversationState.CONSENT:
            return handle_consent_turn(session, text)[1]
        if st == ConversationState.CONCERN_CAPTURE:
            session.concern_text = text.strip()
            session.state = ConversationState.CONCERN_READBACK
            return f"Aapne bataya: {session.concern_text}. Kya maine sahi samjha?"
        if st == ConversationState.CONCERN_READBACK:
            return handle_readback_turn(session, text)[1]
        if st == ConversationState.BARRIER_CAPTURE:
            return handle_barrier_turn(session, text)[1]
        if st == ConversationState.CALLBACK_CAPTURE:
            return handle_callback_turn(session, text)[1]
        session.state = ConversationState.CLOSING
        return "Dhanyawad, aapka din shubh ho."
