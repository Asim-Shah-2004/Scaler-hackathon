from app.services import benefits


def test_pregnant_woman_gets_central_schemes_and_state_ones():
    found = benefits.for_user({"city": "Nagpur", "pregnant": True, "children": 0, "age": 24, "low_income": True})
    names = {item["short"] for item in found["eligible"]}
    assert {"PMMVY", "JSY"} <= names
    assert all(item["level"] in {"central", "Maharashtra"} for item in found["eligible"] + found["possible"])
    assert not any(item["category"] == "girl_child" for item in found["eligible"])


def test_unknown_details_become_questions():
    found = benefits.for_user({"city": "Nagpur"})
    assert found["possible"] and "whether you are pregnant" in found["ask"]


def test_men_get_none():
    assert benefits.for_user({"gender": "male", "city": "Pune"})["eligible"] == []
