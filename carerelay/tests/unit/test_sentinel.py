from carerelay.agents.sentinel import requires_human_handoff


def test_sentinel_detects_red_flag() -> None:
    assert requires_human_handoff("I cannot breathe")


def test_sentinel_ignores_routine_concern() -> None:
    assert not requires_human_handoff("period pain")
