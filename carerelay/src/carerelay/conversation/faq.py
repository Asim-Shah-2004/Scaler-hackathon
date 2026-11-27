from carerelay.domain.facts import FactType
from carerelay.ledger.commitments import CommitmentLedger
from carerelay.ledger.truthgate import TruthGate, UtterancePlan, UtteranceSegment

_APPT_QUERY = ("thursday", "guruwar", "kahan", "where", "appointment", "kab")
_CALLBACK_QUERY = ("call aayega", "callback", "kab call")


def try_answer_faq(
    call_id: str,
    case_id: str,
    text: str,
    ledger: CommitmentLedger,
    gate: TruthGate,
) -> str | None:
    low = text.lower()
    appointment = _answer_appointment(call_id, case_id, low, ledger, gate)
    if appointment is not None:
        return appointment
    return _answer_callback(call_id, case_id, low, ledger, gate)


def _answer_appointment(
    call_id: str,
    case_id: str,
    text: str,
    ledger: CommitmentLedger,
    gate: TruthGate,
) -> str | None:
    if not any(query in text for query in _APPT_QUERY):
        return None
    fact = _find_latest(ledger, FactType.APPOINTMENT_CONFIRMED)
    template = "appointment_confirmed" if fact is not None else "appointment_confirmed"
    refs = [fact.id] if fact is not None else ["missing_appt"]
    plan = UtterancePlan(
        call_id=call_id,
        case_id=case_id,
        segments=[UtteranceSegment(template_id=template, fact_refs=refs)],
    )
    return gate.render(plan, ledger).spoken_text


def _answer_callback(
    call_id: str,
    case_id: str,
    text: str,
    ledger: CommitmentLedger,
    gate: TruthGate,
) -> str | None:
    if not any(query in text for query in _CALLBACK_QUERY):
        return None
    fact = _find_latest(ledger, FactType.CALLBACK_TIME_CONFIRMED)
    if fact is None:
        return None
    plan = UtterancePlan(
        call_id=call_id,
        case_id=case_id,
        segments=[UtteranceSegment(template_id="callback_confirmed", fact_refs=[fact.id])],
    )
    return gate.render(plan, ledger).spoken_text


def _find_latest(ledger: CommitmentLedger, fact_type: FactType) -> object | None:
    matches = [fact for fact in ledger.all_committed() if fact.fact_type == fact_type]
    return matches[-1] if matches else None
