from carerelay.agents.repair import unclear_span


def test_repair_reasks_only_unclear_span() -> None:
    assert unclear_span("PCOS", 0.4) == "Sirf PCOS dobara bataiye"


def test_repair_keeps_confident_text() -> None:
    assert unclear_span("PCOS", 0.9) == "PCOS"
