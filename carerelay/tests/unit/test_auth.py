from carerelay.api.auth import create_token, verify_token
from carerelay.domain.roles import Role


def test_round_trip_signed_role_token() -> None:
    token = create_token("coordinator-1", Role.COORDINATOR)
    subject, role = verify_token(token)
    assert subject == "coordinator-1"
    assert role == Role.COORDINATOR
