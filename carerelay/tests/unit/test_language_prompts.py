from carerelay.agents.prompts.hi import OPENING
from carerelay.agents.prompts.en import OPENING as EN_OPENING


def test_language_prompts_exist() -> None:
    assert "CARE RELAY" in OPENING
    assert "CARE RELAY" in EN_OPENING
