from fastapi.testclient import TestClient

from carerelay.api.app import create_app


def test_stream_schema_route() -> None:
    with TestClient(create_app()) as client:
        response = client.get("/v1/stream/coordinator/schema")
        assert response.status_code == 200
        assert response.json()["role"] == "coordinator"
