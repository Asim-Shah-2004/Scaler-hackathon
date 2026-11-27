from fastapi.testclient import TestClient
from carerelay.api.app import create_app


def test_doctor_queue_route() -> None:
    with TestClient(create_app()) as client:
        assert client.get("/v1/doctor/queue").status_code == 200
