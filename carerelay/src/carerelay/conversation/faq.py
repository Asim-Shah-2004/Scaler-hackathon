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
    if any(q in low for q in _APPT_QUERY):
        fact = _find_latest(ledger, FactType.APPOINTMENT_CONFIRMED)
        if fact is not None:
            plan = UtterancePlan(
                call_id=call_id, case_id=case_id,
                segments=[UtteranceSegment(template_id="appointment_confirmed", fact_refs=[fact.id])],
            )
            return gate.render(plan, ledger).spoken_text
        pend = _find_latest(ledger, FactType.APPOINTMENT_PENDING)
        refs = [pend.id] if pend is not None else ["missing_appt"]
        plan = UtterancePlan(
            call_id=call_id, case_id=case_id,
            segments=[UtteranceSegment(template_id="appointment_confirmed", fact_refs=refs)],
        )
        return gate.render(plan, ledger).spoken_text
    if any(q in low for q in _CALLBACK_QUERY):
        fact = _find_latest(ledger, FactType.CALLBACK_TIME_CONFIRMED)
        if fact is not None:
            plan = UtterancePlan(
                call_id=call_id, case_id=case_id,
                segments=[UtteranceSegment(template_id="callback_confirmed", fact_refs=[fact.id])],
            )
            return gate.render(plan, ledger).spoken_text
    return None


def _find_latest(ledger: CommitmentLedger, ftype: FactType):  # type: ignore[no-untyped-def]
    matches = [f for f in ledger.all_committed() if f.fact_type == ftype]
    return matches[-1] if matches else None
