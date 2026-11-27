from carerelay.seed.scenarios import run_scenario


def test_s10_barge_in() -> None:
    assert run_scenario("S10")["status"] == "passed"
