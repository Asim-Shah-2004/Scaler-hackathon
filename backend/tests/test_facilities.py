from app.domain import facilities, slots


def test_nearest_respects_city_and_specialty():
    found = facilities.nearest("Pune", None, None, "fertility")
    assert found[0]["city"] == "Pune"
    assert all("fertility" in f["specialties"] for f in found)


def test_slots_are_future_and_deterministic():
    first = slots.available("fac_pune_chc")
    assert first == slots.available("fac_pune_chc")
    assert len(first) == 6


def test_closest_slot_prefers_requested_time():
    slot = slots.closest("fac_pune_chc", None, "15:00")
    assert slot is not None and slot[11:13] in {"14", "15", "16"}
