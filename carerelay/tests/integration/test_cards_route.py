from fastapi.testclient import TestClient
from carerelay.api.app import create_app


def test_cards_list_route() -> None:
    with TestClient(create_app()) as client:
        assert client.get("/v1/cards").status_code == 200
