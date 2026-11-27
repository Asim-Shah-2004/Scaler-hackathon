from fastapi import APIRouter

router = APIRouter(prefix="/v1/cards", tags=["cards"])


@router.get("")
async def list_cards() -> dict[str, list[str]]:
    return {"cards": []}
