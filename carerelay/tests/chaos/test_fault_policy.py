from carerelay.realtime.faults import FaultPolicy


def test_fault_policy_is_explicit() -> None:
    policy = FaultPolicy(drop=True, duplicate=True, delay_ms=50, reorder=True)
    assert policy.delay_ms == 50
