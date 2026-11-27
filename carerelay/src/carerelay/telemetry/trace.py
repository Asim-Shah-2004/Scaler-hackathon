from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class TurnTrace:
    call_id: str
    epoch: int
    vad_ms: float = 0.0
    stt_ms: float = 0.0
    route_ms: float = 0.0
