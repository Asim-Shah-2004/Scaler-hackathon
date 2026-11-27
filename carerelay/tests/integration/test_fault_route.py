from fastapi.testclient import TestClient

from carerelay.api.app import create_app


def test_fault_route_accepts_policy() -> None:
    with TestClient(create_app()) as client:
        response = client.post("/v1/demo/fault/drop")
        assert response.status_code == 200
        assert response.json()["fault"] == "drop"
