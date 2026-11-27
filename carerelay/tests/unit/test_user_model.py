from carerelay.domain.roles import User


def test_user_model_exists() -> None:
    assert User(id="u1", role="admin").display_label == ""
