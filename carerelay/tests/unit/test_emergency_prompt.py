from carerelay.agents.prompts.hi import EMERGENCY


def test_emergency_prompt_is_human_handoff() -> None:
    assert "human coordinator" in EMERGENCY
