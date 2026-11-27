from carerelay.ledger.truthgate import UtterancePlan, UtteranceSegment


def plan_neutral(call_id: str, case_id: str, template_id: str = "neutral_ack") -> UtterancePlan:
    return UtterancePlan(
        call_id=call_id,
        case_id=case_id,
        segments=[UtteranceSegment(template_id=template_id)],
    )
