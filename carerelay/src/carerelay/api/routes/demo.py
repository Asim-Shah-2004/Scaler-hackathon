from fastapi import APIRouter

router = APIRouter(prefix="/v1/demo", tags=["demo"])


@router.post("/reset")
async def reset_demo() -> dict[str, str]:
    return {"status": "reset", "mode": "local_simulation"}
