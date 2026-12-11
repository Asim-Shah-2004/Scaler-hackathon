import json
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.agent import actions as act
from app.api import deps
from app.main import create_app
from app.services import cards
from tests import fakes


class Api:
    def __init__(self, client: TestClient, c: fakes.Container) -> None:
        self.client = client
        self.c = c

    def login(self, phone: str = "+919876543210") -> dict[str, str]:
        response = self.client.post("/v1/auth/demo", json={"phone": phone, "code": "123456"})
        assert response.status_code == 200, response.text
        return {"Authorization": f"Bearer {response.json()['token']}"}

    def turn(
        self, headers: dict[str, str], text: str | None = None, audio: bytes | None = None, **form: str
    ) -> list[dict]:
        files = {"audio": ("a.webm", audio, "audio/webm")} if audio else None
        data = {"language": "hi-IN", **({"text": text} if text else {}), **form}
        response = self.client.post("/v1/voice/turn", data=data, files=files, headers=headers)
        assert response.status_code == 200, response.text
        return [json.loads(line) for line in response.text.splitlines()]

    def propose(self, headers: dict[str, str], action: dict) -> dict:
        user_id = self.client.get("/v1/me", headers=headers).json()["id"]

        async def run() -> dict:
            user = await self.c.store.get("users", user_id)
            card, _ = await cards.handle(self.c.store, user, act.parse({"actions": [action]})[0])
            return card

        return self.client.portal.call(run)


@pytest.fixture
def api() -> Iterator[Api]:
    deps.VOICE_LIMIT._buckets.clear()
    c = fakes.container()
    app = create_app(c.settings, c)
    with TestClient(app) as client:
        yield Api(client, c)


pytest_plugins = ["tests.http_mock"]
