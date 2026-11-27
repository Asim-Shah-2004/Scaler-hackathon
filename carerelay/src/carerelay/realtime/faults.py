from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class FaultPolicy:
    drop: bool = False
    duplicate: bool = False
    delay_ms: int = 0
    reorder: bool = False
