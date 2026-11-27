from collections.abc import Mapping

import httpx


class GroqClient:
    def __init__(self, api_key: str, base_url: str = "https://api.groq.com/openai/v1") -> None:
        self._api_key = api_key
        self._base_url = base_url.rstrip("/")
        self._client = httpx.AsyncClient(http2=True, timeout=httpx.Timeout(10.0))

    async def models(self) -> list[dict[str, object]]:
        if not self._api_key:
            return []
        response = await self._client.get(
            f"{self._base_url}/models",
            headers={"Authorization": f"Bearer {self._api_key}"},
        )
        response.raise_for_status()
        payload = response.json()
        data = payload.get("data", []) if isinstance(payload, dict) else []
        return [item for item in data if isinstance(item, dict)]

    async def close(self) -> None:
        await self._client.aclose()
