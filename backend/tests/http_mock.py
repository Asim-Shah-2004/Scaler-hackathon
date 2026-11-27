from collections.abc import Callable

import httpx
import pytest

from app.core import http

Handler = Callable[[httpx.Request], httpx.Response]


@pytest.fixture
def mock_http(monkeypatch):
    def install(handler: Handler) -> list[httpx.Request]:
        seen: list[httpx.Request] = []

        def record(request: httpx.Request) -> httpx.Response:
            seen.append(request)
            return handler(request)

        monkeypatch.setattr(http, "_client", httpx.AsyncClient(transport=httpx.MockTransport(record)))
        return seen

    yield install
    monkeypatch.setattr(http, "_client", None)
