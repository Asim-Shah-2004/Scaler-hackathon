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


def test_send_and_screen_commands():
    from app.agent import commands

    assert [a.screen for a in commands.detect("show me government schemes")] == ["benefits"]
    assert [a.screen for a in commands.detect("make a note for my doctor")] == ["doctor"]
    assert commands.SEND_WHATSAPP.search("send it on whatsapp")


def test_whatsapp_chunks_keep_blocks_under_limit():
    from app.services.whatsapp_out import chunks

    text = "\n\n".join("Block " + "x" * 400 for _ in range(10))
    parts = chunks(text)
    assert all(len(part) <= 1500 for part in parts) and len(parts) > 1


def test_concerns_in_different_places_are_not_duplicates():
    from app.domain.body_regions import guess
    from app.services.cards import signature

    belly = {"type": "concern", "data": {"specialty": "gynaecology", "summary": "lower belly pain"}}
    head = {"type": "concern", "data": {"specialty": "gynaecology", "summary": "headache every evening"}}
    assert signature(belly) != signature(head)
    assert guess("burning urine") == "pelvis" and guess("swelling in my feet") == "leg"


def test_different_symptoms_in_one_place_are_kept():
    from app.services.cards import signature

    dizzy = {"type": "concern", "data": {"specialty": "general", "summary": "feel dizzy when standing"}}
    headache = {"type": "concern", "data": {"specialty": "general", "summary": "headaches every evening"}}
    again = {"type": "concern", "data": {"specialty": "general", "summary": "Headaches in the evening"}}
    assert signature(dizzy) != signature(headache)
    assert signature(headache) == signature(again)
