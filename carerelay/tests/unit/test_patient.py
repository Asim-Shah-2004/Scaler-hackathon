from carerelay.domain.identity import Patient


def test_patient_model_exists() -> None:
    patient = Patient(id="p1", preferred_language="hi")
    assert patient.shared_phone is False
