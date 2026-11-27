from app.domain import safety


def test_detects_red_flags_across_scripts():
    assert safety.detect("मेरे पति मुझे मारते हैं").kind == "violence"
    assert safety.detect("I am pregnant and bleeding a lot").kind in {"pregnancy_danger", "heavy_bleeding"}
    assert safety.detect("mujhe jeena nahi hai").kind == "self_harm"
    assert safety.detect("bahut khoon aa raha hai").kind == "heavy_bleeding"


def test_ordinary_period_pain_is_not_emergency():
    assert safety.detect("periods mein dard hota hai") is None


def test_helplines_are_known_numbers():
    assert [h["number"] for h in safety.helplines(("ambulance", "mental_health"))] == ["108", "14416"]
