from carerelay.seed.scenarios import run_scenario


def test_s1_wrong_recipient() -> None:
    assert run_scenario("S1")["status"] == "passed"
