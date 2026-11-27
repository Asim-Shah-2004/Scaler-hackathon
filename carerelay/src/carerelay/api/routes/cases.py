from fastapi import APIRouter

router = APIRouter(prefix="/v1/cases", tags=["cases"])


@router.get("")
async def list_cases() -> dict[str, list[str]]:
    return {"cases": []}
