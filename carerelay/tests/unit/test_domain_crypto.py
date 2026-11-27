import os
from datetime import UTC, datetime, timedelta

import pytest

from carerelay.domain.referral import Referral, ReferralStatus, next_escalation_role
from carerelay.domain.roles import Role
from carerelay.domain.timeline import compute_event_hash
from carerelay.persistence.crypto import EnvelopeCrypto


def test_referral_invariant() -> None:
    now = datetime(2026, 1, 1, 9, 0, tzinfo=UTC)
    ref = Referral(
        id="ref_1", case_id="c1", origin_hospital_id="h1", receiving_clinic_id="cl1",
        status=ReferralStatus.QUEUED, owner_id="u1", owner_role=Role.HOSPITAL_STAFF,
        deadline_at=now + timedelta(hours=4), created_at=now, updated_at=now,
    )
    assert ref.owner_id == "u1"
    with pytest.raises(ValueError):
        Referral(
            id="ref_bad", case_id="c1", origin_hospital_id="h1", receiving_clinic_id="cl1",
            status=ReferralStatus.QUEUED, owner_id="", owner_role=Role.HOSPITAL_STAFF,
            deadline_at=now, created_at=now, updated_at=now,
        )


def test_escalation_ladder() -> None:
    r1, lvl1, _ = next_escalation_role(Role.COORDINATOR, 0)
    assert (r1, lvl1) == (Role.SENIOR_COORDINATOR, 1)
    r2, lvl2, _ = next_escalation_role(r1, lvl1)
    assert (r2, lvl2) == (Role.ADMIN, 2)


def test_envelope_crypto_and_timeline_hash() -> None:
    crypto = EnvelopeCrypto(os.urandom(32))
    dek = crypto.generate_wrapped_dek()
    ct = crypto.encrypt_field(dek, "severe pain during periods")
    assert ct != "severe pain during periods"
    assert crypto.decrypt_field(dek, ct) == "severe pain during periods"
    assert crypto.encrypt_field(dek, "") == ""
    assert crypto.decrypt_field(dek, "") == ""
    h1 = compute_event_hash(1, "c1", "create_case", "u1", "{}", "GENESIS")
    h2 = compute_event_hash(1, "c1", "create_case", "u1", "{}", "GENESIS")
    assert h1 == h2
