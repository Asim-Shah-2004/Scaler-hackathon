from fastapi import APIRouter

from carerelay.agents.registry import AgentRegistry

router = APIRouter(prefix="/v1", tags=["health"])


@router.get("/health")
async def health() -> dict[str, object]:
    return {"status": "ok", "models": AgentRegistry().health(), "mode": "local_simulation"}
