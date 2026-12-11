from app.agent import commands
from app.services import glance, match


def test_best_care_reads_specialty_needs_and_concern():
    found = commands.best_care(
        "I keep bleeding between periods and I'm scared. Please find me the best gynaecologist near me, a woman doctor."
    )
    assert found and found.specialty == "gynaecology"
    assert set(found.needs) == {"female_doctor", "near"}
    assert found.concern == "I keep bleeding between periods and I'm scared"
    assert commands.best_care("Find a gynaecologist near me") is None


def test_score_prefers_women_clinic_when_asked():
    plain = {"name": "City Clinic", "rating": 4.6, "rating_count": 300, "distance_km": 2.0}
    women = {"name": "Women's Care Clinic", "rating": 4.4, "rating_count": 200, "distance_km": 2.5}
    assert match._score(women, ["female_doctor"]) > match._score(plain, ["female_doctor"])
    assert match._score(plain, []) > match._score(women, [])


def test_checkups_follow_age():
    young = {c["name"] for c in glance.checkups(22)}
    older = {c["name"] for c in glance.checkups(50)}
    assert "Cervical screening (VIA or Pap)" not in young
    assert {"Cervical screening (VIA or Pap)", "Bone health and calcium"} <= older
    assert glance.checkups(None) == []
