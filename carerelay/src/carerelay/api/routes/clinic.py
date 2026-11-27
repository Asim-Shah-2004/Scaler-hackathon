from fastapi import APIRouter

router = APIRouter(prefix="/v1/clinic", tags=["clinic"])


@router.get("/queue")
async def clinic_queue() -> dict[str, list[str]]:
    return {"referrals": []}
