from carerelay.seed.scenarios import run_all


def test_scenario_registry_smoke() -> None:
    results = run_all()
    assert len(results) == 10
    assert all(result["status"] == "passed" for result in results)
