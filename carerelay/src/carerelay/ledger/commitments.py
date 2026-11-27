from datetime import UTC, datetime

from carerelay.core.ids import new_id
from carerelay.domain.facts import CaseFact, FactStatus, FactType


def _make_fact(
    case_id: str,
    fact_type: FactType,
    status: FactStatus,
    value: str,
    epoch: int,
    owner_id: str,
    window: str,
) -> CaseFact:
    return CaseFact(
        id=new_id("fact"), case_id=case_id, fact_type=fact_type, status=status,
        value=value, owner_id=owner_id, next_update_window=window, epoch=epoch,
        created_at=datetime.now(UTC),
    )


class CommitmentLedger:
    def __init__(self) -> None:
        self._facts: dict[str, CaseFact] = {}

    def propose(
        self, case_id: str, fact_type: FactType, value: str,
        epoch: int = 0, owner_id: str = "", next_update_window: str = "",
    ) -> CaseFact:
        fact = _make_fact(case_id, fact_type, FactStatus.PROPOSED, value, epoch, owner_id, next_update_window)
        self._facts[fact.id] = fact
        return fact

    def commit(self, fact_id: str) -> CaseFact | None:
        fact = self._facts.get(fact_id)
        if fact is None:
            return None
        updated = fact.model_copy(update={"status": FactStatus.COMMITTED})
        self._facts[fact_id] = updated
        return updated

    def add_committed(
        self, case_id: str, fact_type: FactType, value: str,
        owner_id: str = "", next_update_window: str = "",
    ) -> CaseFact:
        fact = _make_fact(case_id, fact_type, FactStatus.COMMITTED, value, 0, owner_id, next_update_window)
        self._facts[fact.id] = fact
        return fact

    def void_stale_proposals(self, current_epoch: int) -> int:
        voided = 0
        for fid, fact in list(self._facts.items()):
            if fact.status == FactStatus.PROPOSED and fact.epoch < current_epoch:
                self._facts[fid] = fact.model_copy(update={"status": FactStatus.VOIDED})
                voided += 1
        return voided

    def get_committed(self, fact_id: str) -> CaseFact | None:
        fact = self._facts.get(fact_id)
        return fact if fact is not None and fact.status == FactStatus.COMMITTED else None

    def get(self, fact_id: str) -> CaseFact | None:
        return self._facts.get(fact_id)

    def all_committed(self) -> list[CaseFact]:
        return [f for f in self._facts.values() if f.status == FactStatus.COMMITTED]
