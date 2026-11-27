from carerelay.actions.registry import make_result
from carerelay.domain.roles import Role


def test_action_result_details_are_typed() -> None:
    from carerelay.actions.registry import ActionRequest

    req = ActionRequest(action_type="create_case", case_id="c1", actor_id="u1", actor_role=Role.ADMIN, idempotency_key="k1")
    result = make_result(req, "e1", 1, status="ok")
    assert result.details["status"] == "ok"
