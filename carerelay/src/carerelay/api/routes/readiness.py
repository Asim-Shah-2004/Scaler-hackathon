from fastapi import APIRouter

router = APIRouter(prefix="/v1", tags=["health"])


@router.get("/ready")
async def ready() -> dict[str, str]:
    return {"status": "ready"}
