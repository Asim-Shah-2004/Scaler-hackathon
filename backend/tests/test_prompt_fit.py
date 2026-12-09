from app.agent.prompt import fit


def test_fit_keeps_newest_turns_within_budget():
    turns = [{"role": "user", "content": str(i) * 100} for i in range(10)]
    kept = fit(turns, used=500, budget=900)
    assert kept == turns[-3:]
    assert fit(turns, used=0, budget=10**6) == turns
