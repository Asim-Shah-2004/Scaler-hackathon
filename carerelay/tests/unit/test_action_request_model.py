from carerelay.actions.registry import ActionRequest
from carerelay.domain.roles import Role


def test_action_request_role_is_typed() -> None:
    request = ActionRequest(action_type="create_case", case_id="c1", actor_id="u1", actor_role=Role.ADMIN, idempotency_key="k1")
    assert request.actor_role is Role.ADMIN
