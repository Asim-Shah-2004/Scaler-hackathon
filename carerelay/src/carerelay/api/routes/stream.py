from fastapi import APIRouter

router = APIRouter(prefix="/v1", tags=["stream"])


@router.get("/stream/{role}/schema")
async def stream_schema(role: str) -> dict[str, str]:
    return {"role": role, "transport": "websocket"}
