from fastapi import APIRouter

router = APIRouter(prefix="/v1", tags=["voice"])


@router.post("/voice/{call_id}/token")
async def voice_token(call_id: str) -> dict[str, str]:
    return {"call_id": call_id, "mode": "local_simulation"}
