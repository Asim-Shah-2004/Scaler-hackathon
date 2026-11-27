from carerelay.domain.roles import Role


def test_hospital_admin_role_is_distinct() -> None:
    assert Role.ADMIN.value == "admin"
