from fastapi import APIRouter

router = APIRouter(prefix="/v1/demo", tags=["fault"])


@router.post("/fault/{fault_type}")
async def inject_fault(fault_type: str) -> dict[str, str]:
    return {"fault": fault_type, "status": "configured"}
