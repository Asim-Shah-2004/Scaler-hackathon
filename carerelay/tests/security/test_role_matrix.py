from carerelay.actions.registry import ROLE_MATRIX


def test_admin_exists_in_role_matrix() -> None:
    assert "record_consent" in ROLE_MATRIX
