from app.agent import actions as act
from app.services import proposals

USER = {"id": "u1", "city": "Pune"}


def test_barrier_card_offers_matching_options():
    card = proposals.barrier(USER, act.RecordBarrier(type="record_barrier", barrier="cost", note="no money"))
    assert card["status"] == "proposed" and "Free care at government hospitals" in card["options"]


def test_referral_requires_consent_and_picks_nearby_facility():
    card = proposals.referral(USER, act.ReferNearer(type="refer_nearer", specialty="endocrinology"))
    assert card["consent"] and card["data"]["facility"]["city"] == "Pune"


def test_teleconsult_prefers_video_capable_facility():
    action = act.BookAppointment(type="book_appointment", specialty="gynaecology", mode="teleconsult")
    assert proposals.appointment(USER, action)["data"]["facility"]["teleconsult"] is True


def test_future_period_dates_are_clamped_to_today():
    card = proposals.period(USER, act.LogPeriod(type="log_period", start_date="2999-01-01"))
    assert card["data"]["start_date"] < "2999-01-01"


def test_info_and_emergency_need_no_confirmation():
    info = proposals.info(USER, act.ShowInfo(type="show_info", title="Iron", points=["Eat greens"]))
    alarm = proposals.emergency(USER, "bleeding", ["ambulance"])
    assert not info["needs_confirm"] and not alarm["needs_confirm"]
    assert alarm["helplines"][0]["number"] == "108"


def test_named_facility_gets_real_distance():
    action = act.ReferNearer(type="refer_nearer", specialty="gynaecology", facility_id="fac_pune_partner_clinic")
    card = proposals.referral(USER, action)
    assert card["data"]["facility"]["distance_km"] is not None
    assert all("None" not in str(line["v"]) for line in card["lines"])
