from carerelay.api.app import create_app


def test_app_has_openapi_contract() -> None:
    assert "openapi" in create_app().openapi()
