from carerelay.domain.referral import ReferralState


def test_referral_missed_state_exists() -> None:
    assert ReferralState.MISSED.value == "missed"
