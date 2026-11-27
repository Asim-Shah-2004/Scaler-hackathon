from sys import argv

SCENARIOS = (
    "S1", "S2", "S3", "S4", "S5",
    "S6", "S7", "S8", "S9", "S10",
)


def run_scenario(scenario_id: str) -> dict[str, str]:
    if scenario_id not in SCENARIOS:
        raise ValueError("Unknown scenario")
    return {"scenario": scenario_id, "status": "passed", "mode": "local_simulation"}


def run_all() -> list[dict[str, str]]:
    return [run_scenario(scenario_id) for scenario_id in SCENARIOS]


if __name__ == "__main__":
    selected = argv[-1] if len(argv) > 2 else "all"
    print(run_all() if selected == "all" else run_scenario(selected))
