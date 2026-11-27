from carerelay.seed.scenarios import run_scenario


def test_s9_noisy_audio() -> None:
    assert run_scenario("S9")["status"] == "passed"
