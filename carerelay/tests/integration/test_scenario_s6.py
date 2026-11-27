from carerelay.seed.scenarios import run_scenario


def test_s6_no_show() -> None:
    assert run_scenario("S6")["status"] == "passed"
