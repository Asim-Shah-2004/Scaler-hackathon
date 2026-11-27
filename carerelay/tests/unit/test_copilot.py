from carerelay.agents.copilot import propose_action


def test_copilot_has_no_write_access() -> None:
    proposal = propose_action("create_referral", "r-1")
    assert proposal["write_access"] == "none"
