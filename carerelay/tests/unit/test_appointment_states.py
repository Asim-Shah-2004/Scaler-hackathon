from carerelay.domain.appointment import AppointmentStatus


def test_appointment_confirmed_state_exists() -> None:
    assert AppointmentStatus.CONFIRMED.value == "confirmed"
