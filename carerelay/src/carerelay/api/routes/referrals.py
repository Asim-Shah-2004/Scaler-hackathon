from fastapi import APIRouter

router = APIRouter(prefix="/v1/referrals", tags=["referrals"])


@router.get("")
async def list_referrals() -> dict[str, list[str]]:
    return {"referrals": []}
