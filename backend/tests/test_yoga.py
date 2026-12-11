from app.domain import yoga


def test_routine_fits_minutes_and_ends_in_rest():
    for concern in yoga.PATHS:
        poses = yoga.routine(concern, 30)
        assert poses[-1]["id"] == "shavasana"
        assert sum(p["minutes"] for p in poses) <= 30
        assert len(poses) >= 3


def test_pregnancy_and_period_drop_unsafe_poses():
    pregnant = {p["id"] for p in yoga.care_path("pcos", {"pregnant": True})["yoga"]["poses"]}
    assert not pregnant & {"bhujangasana", "setu_bandhasana", "surya_namaskar"}
    period = yoga.care_path("sleep", {}, on_period=True)["yoga"]
    assert "viparita_karani" not in {p["id"] for p in period["poses"]}
    assert "Legs up the wall" in period["skipped"] and period["why_skipped"] == "your period"


def test_every_path_has_all_four_parts():
    for concern in yoga.PATHS:
        path = yoga.care_path(concern, {})
        assert path["remedies"] and path["eat"] and path["doctor_if"] and path["yoga"]["poses"]
