from carerelay.seed.scenarios import run_scenario


def test_s4_duplicate_events() -> None:
    assert run_scenario("S4")["status"] == "passed"
