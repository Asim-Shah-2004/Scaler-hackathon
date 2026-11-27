from carerelay.seed.scenarios import SCENARIOS


def test_scenario_registry_has_ten_ids() -> None:
    assert len(SCENARIOS) == 10
