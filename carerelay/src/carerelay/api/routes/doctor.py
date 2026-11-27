from fastapi import APIRouter

router = APIRouter(prefix="/v1/doctor", tags=["doctor"])


@router.get("/queue")
async def review_queue() -> dict[str, list[str]]:
    return {"packets": []}
