from fastapi import APIRouter

router = APIRouter(prefix="/v1/consent", tags=["consent"])


@router.get("")
async def consent_status() -> dict[str, str]:
    return {"status": "not_recorded"}
