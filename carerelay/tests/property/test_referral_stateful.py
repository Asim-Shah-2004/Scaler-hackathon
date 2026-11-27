from datetime import UTC, datetime, timedelta

from hypothesis import settings
from hypothesis.stateful import RuleBasedStateMachine, invariant, rule

from carerelay.domain.referral import Referral, ReferralStatus, next_escalation_role
from carerelay.domain.roles import Role


class ReferralStateMachine(RuleBasedStateMachine):
    def __init__(self) -> None:
        super().__init__()
        self.now = datetime(2026, 1, 1, 9, 0, tzinfo=UTC)
        self.ref = Referral(
            id="ref_prop",
            case_id="c_prop",
            origin_hospital_id="hosp_1",
            receiving_clinic_id="clinic_1",
            status=ReferralStatus.QUEUED,
            owner_id="hosp_staff_1",
            owner_role=Role.HOSPITAL_STAFF,
            deadline_at=self.now + timedelta(hours=12),
            created_at=self.now,
            updated_at=self.now,
        )

    @rule()
    def deliver(self) -> None:
        if self.ref.status == ReferralStatus.QUEUED:
            self.ref.status = ReferralStatus.DELIVERED

    @rule()
    def clinic_accept(self) -> None:
        if self.ref.status in {ReferralStatus.QUEUED, ReferralStatus.DELIVERED}:
            self.ref = self.ref.model_copy(
                update={
                    "status": ReferralStatus.ACCEPTED,
                    "owner_id": "clinic_staff_1",
                    "owner_role": Role.CLINIC_STAFF,
                    "deadline_at": self.now + timedelta(hours=24),
                }
            )

    @rule()
    def clinic_decline(self) -> None:
        if self.ref.status in {ReferralStatus.QUEUED, ReferralStatus.DELIVERED}:
            self.ref = self.ref.model_copy(
                update={
                    "status": ReferralStatus.FAILED,
                    "owner_id": "coord_1",
                    "owner_role": Role.COORDINATOR,
                    "deadline_at": self.now + timedelta(hours=4),
                }
            )

    @rule()
    def book_slot(self) -> None:
        if self.ref.status == ReferralStatus.ACCEPTED:
            self.ref.status = ReferralStatus.BOOKED

    @rule()
    def record_no_show(self) -> None:
        if self.ref.status == ReferralStatus.BOOKED:
            self.ref = self.ref.model_copy(
                update={
                    "status": ReferralStatus.MISSED,
                    "owner_id": "coord_1",
                    "owner_role": Role.COORDINATOR,
                    "deadline_at": self.now + timedelta(hours=6),
                }
            )

    @rule()
    def escalate(self) -> None:
        if self.ref.status != ReferralStatus.COMPLETED:
            role, lvl, delta = next_escalation_role(self.ref.owner_role, self.ref.escalation_level)
            self.ref = self.ref.model_copy(
                update={
                    "owner_id": f"esc_{role.value}",
                    "owner_role": role,
                    "escalation_level": lvl,
                    "deadline_at": self.now + delta,
                }
            )

    @rule()
    def complete_visit(self) -> None:
        if self.ref.status in {ReferralStatus.ACCEPTED, ReferralStatus.BOOKED}:
            self.ref.status = ReferralStatus.COMPLETED
            self.ref.visit_date = "2026-01-08"

    @invariant()
    def non_terminal_has_owner_and_deadline(self) -> None:
        if self.ref.status != ReferralStatus.COMPLETED:
            assert bool(self.ref.owner_id)
            assert self.ref.owner_role is not None
            assert self.ref.deadline_at is not None


TestReferralMachine = ReferralStateMachine.TestCase
TestReferralMachine.settings = settings(max_examples=50, stateful_step_count=15)
