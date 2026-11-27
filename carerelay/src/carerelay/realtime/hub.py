from collections import defaultdict


class RealtimeHub:
    def __init__(self) -> None:
        self._events: dict[int, dict[str, object]] = {}
        self._case_sequences: dict[str, list[int]] = defaultdict(list)

    def publish(self, seq: int, case_id: str, event: dict[str, object]) -> None:
        if seq in self._events:
            return
        self._events[seq] = event
        self._case_sequences[case_id].append(seq)

    def replay(self, case_id: str, last_seq: int) -> list[dict[str, object]]:
        sequences = self._case_sequences.get(case_id, [])
        return [self._events[seq] for seq in sequences if seq > last_seq]

    def latest(self) -> dict[int, dict[str, object]]:
        return dict(self._events)
