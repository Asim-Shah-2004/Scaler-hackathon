from carerelay.seed.scenarios import run_scenario


def test_s5_reconnect() -> None:
    assert run_scenario("S5")["status"] == "passed"
