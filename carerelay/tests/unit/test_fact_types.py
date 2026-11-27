from carerelay.domain.facts import FactType


def test_fact_types_include_booking_and_completion() -> None:
    assert FactType.APPOINTMENT_CONFIRMED.value == "appointment.confirmed"
    assert FactType.VISIT_COMPLETED.value == "visit.completed"
