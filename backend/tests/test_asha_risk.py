from app.services.asha import floor_risk


def test_danger_signs_force_high():
    assert floor_risk("low", "7 months pregnant, swollen face and headache") == "high"
    assert floor_risk("medium", "बेहोश हो गई") == "high"


def test_anaemia_is_at_least_medium():
    assert floor_risk("low", "सुनीता, खून की कमी है") == "medium"
    assert floor_risk("low", "anemia and weakness") == "medium"


def test_plain_visit_stays_low():
    assert floor_risk("low", "routine visit, all well") == "low"


def test_high_risk_reply_is_urgent():
    from app.services.asha import urgent_reply

    assert "108" in urgent_reply("कविता की जाँच इस सप्ताह कराएँ।", "high", "hi-IN")
    assert urgent_reply("Call 108 now.", "high", "en-IN") == "Call 108 now."
    assert urgent_reply("Saved.", "low", "en-IN") == "Saved."
