from carerelay.seed.scenarios import run_scenario


def test_s7_clinic_visit_completion() -> None:
    assert run_scenario("S7")["status"] == "passed"
