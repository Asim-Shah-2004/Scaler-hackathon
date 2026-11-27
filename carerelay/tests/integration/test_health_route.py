from fastapi.testclient import TestClient

from carerelay.api.app import create_app


def test_health_route_is_offline_ready() -> None:
    with TestClient(create_app()) as client:
        response = client.get("/v1/health")
        assert response.status_code == 200
        assert response.json()["mode"] == "local_simulation"
