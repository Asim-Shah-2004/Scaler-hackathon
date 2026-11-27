from carerelay.api.app import create_app


def test_openapi_contains_health_and_ready_paths() -> None:
    paths = create_app().openapi()["paths"]
    assert "/v1/health" in paths
    assert "/v1/ready" in paths
