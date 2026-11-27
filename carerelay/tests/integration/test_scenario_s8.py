from carerelay.seed.scenarios import run_scenario


def test_s8_emergency_handoff() -> None:
    assert run_scenario("S8")["status"] == "passed"
