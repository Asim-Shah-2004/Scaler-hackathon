from carerelay.seed.scenarios import run_scenario


def test_s2_consent_correction() -> None:
    assert run_scenario("S2")["scenario"] == "S2"
