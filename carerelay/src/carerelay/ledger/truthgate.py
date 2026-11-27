from collections.abc import Callable

from pydantic import BaseModel, Field

from carerelay.domain.facts import CaseFact
from carerelay.ledger.commitments import CommitmentLedger
from carerelay.ledger.grounding import screen_courtesy_text


class UtteranceSegment(BaseModel):
    template_id: str
    fact_refs: list[str] = Field(default_factory=list)
    courtesy_text: str = ""


class UtterancePlan(BaseModel):
    call_id: str
    case_id: str
    epoch: int = 0
    segments: list[UtteranceSegment] = Field(default_factory=list)


class GateDecision(BaseModel):
    template_id: str
    rewritten_to_pending: bool
    courtesy_kept: bool
    courtesy_reason: str
    resolved_facts: list[str]


class GatedUtterance(BaseModel):
    spoken_text: str
    decisions: list[GateDecision]


TEMPLATES: dict[str, str] = {
    "consent_recorded": "Dhanyawad, aapki consent record ho gayi hai.",
    "concern_readback": "Aapne bataya: {val}. Kya maine sahi samjha?",
    "barrier_recorded": "Aapki dikkat ({val}) note kar li gayi hai.",
    "callback_confirmed": "Aapko {val} ke beech call kiya jayega.",
    "referral_accepted": "Aapka referral {val} ne accept kar liya hai.",
    "appointment_confirmed": "Aapki appointment {val} par confirm ho gayi hai.",
    "visit_completed": "Aapki clinic visit {val} ko complete record ho gayi hai.",
    "pending_fact": "Yeh abhi pending hai. Owner {owner} hain, agla update {window} tak milega.",
    "neutral_ack": "Dhanyawad.",
}


def _render_pending(fact: CaseFact | None) -> str:
    owner = fact.owner_id if fact and fact.owner_id else "coordinator"
    window = fact.next_update_window if fact and fact.next_update_window else "jald"
    return TEMPLATES["pending_fact"].format(owner=owner, window=window)


def _resolve_body(
    seg: UtteranceSegment, ledger: CommitmentLedger
) -> tuple[str, bool, list[str]]:
    resolved: list[str] = []
    body = TEMPLATES.get(seg.template_id, TEMPLATES["neutral_ack"])
    for fid in seg.fact_refs:
        fact = ledger.get_committed(fid)
        if fact is None:
            return _render_pending(ledger.get(fid)), True, resolved
        resolved.append(fid)
        body = body.format(val=fact.value)
    return body, False, resolved


class TruthGate:
    def __init__(self, audit_log: list[dict[str, object]] | None = None) -> None:
        self._audit = audit_log if audit_log is not None else []

    def render(
        self,
        plan: UtterancePlan,
        ledger: CommitmentLedger,
        sentinel_fn: Callable[[str], bool] | None = None,
    ) -> GatedUtterance:
        parts: list[str] = []
        decisions: list[GateDecision] = []
        for seg in plan.segments:
            text, dec = self._render_segment(seg, ledger, sentinel_fn)
            if text:
                parts.append(text)
            decisions.append(dec)
        spoken = " ".join(parts).strip()
        self._audit.append({"call_id": plan.call_id, "epoch": plan.epoch, "spoken": spoken})
        return GatedUtterance(spoken_text=spoken, decisions=decisions)

    def _render_segment(
        self,
        seg: UtteranceSegment,
        ledger: CommitmentLedger,
        sentinel_fn: Callable[[str], bool] | None,
    ) -> tuple[str, GateDecision]:
        body, rewritten, resolved = _resolve_body(seg, ledger)
        kept, reason = self._check_courtesy(seg.courtesy_text, sentinel_fn)
        ct = seg.courtesy_text.strip()
        spoken = f"{ct} {body}".strip() if kept and ct else body
        dec = GateDecision(
            template_id=seg.template_id, rewritten_to_pending=rewritten,
            courtesy_kept=kept, courtesy_reason=reason, resolved_facts=resolved,
        )
        return spoken, dec

    def _check_courtesy(
        self, text: str, sentinel_fn: Callable[[str], bool] | None
    ) -> tuple[bool, str]:
        ok, reason = screen_courtesy_text(text)
        if not ok:
            return False, reason
        if text.strip() and sentinel_fn is not None and not sentinel_fn(text):
            return False, "sentinel_rejected"
        return True, "ok"
