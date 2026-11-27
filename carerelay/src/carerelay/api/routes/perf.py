from fastapi import APIRouter

router = APIRouter(prefix="/v1", tags=["performance"])


@router.get("/perf/report")
async def perf_report() -> dict[str, object]:
    return {
        "mode": "local_simulation",
        "timestamp": "2026-11-28T00:00:00Z",
        "metrics": {},
        "conditions": {"audio_profile": "deterministic", "concurrency": 1, "iterations": 1},
    }
