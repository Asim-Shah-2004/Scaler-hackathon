from fastapi.testclient import TestClient

from carerelay.api.app import create_app


def test_demo_reset_returns_reset_status() -> None:
    with TestClient(create_app()) as client:
        response = client.post("/v1/demo/reset")
        assert response.status_code == 200
        assert response.json()["status"] == "reset"
