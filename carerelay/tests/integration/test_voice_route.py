from fastapi.testclient import TestClient

from carerelay.api.app import create_app


def test_voice_token_returns_local_mode() -> None:
    with TestClient(create_app()) as client:
        response = client.post("/v1/voice/call-1/token")
        assert response.status_code == 200
        assert response.json()["call_id"] == "call-1"
