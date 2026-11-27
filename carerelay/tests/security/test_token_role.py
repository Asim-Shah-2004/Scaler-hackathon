from carerelay.api.auth import create_token, verify_token
from carerelay.domain.roles import Role


def test_patient_token_is_not_admin() -> None:
    token = create_token("patient-1", Role.PATIENT_SESSION)
    _, role = verify_token(token)
    assert role is Role.PATIENT_SESSION
