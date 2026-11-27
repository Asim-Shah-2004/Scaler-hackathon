from fastapi.testclient import TestClient
from carerelay.api.app import create_app


def test_consent_status_route() -> None:
    with TestClient(create_app()) as client:
        assert client.get("/v1/consent").status_code == 200
