from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import ORJSONResponse

from carerelay.api.routes.cards import router as cards_router
from carerelay.api.routes.cases import router as cases_router
from carerelay.api.routes.clinic import router as clinic_router
from carerelay.api.routes.consent import router as consent_router
from carerelay.api.routes.doctor import router as doctor_router
from carerelay.api.routes.demo import router as demo_router
from carerelay.api.routes.fault import router as fault_router
from carerelay.api.routes.health import router as health_router
from carerelay.api.routes.perf import router as perf_router
from carerelay.api.routes.readiness import router as readiness_router
from carerelay.api.routes.referrals import router as referrals_router
from carerelay.api.routes.stream import router as stream_router
from carerelay.api.routes.voice import router as voice_router
from carerelay.config import get_settings
from carerelay.persistence.engine import build_engine, build_session_factory
from carerelay.persistence.schema import Base


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    engine = build_engine(settings.database_url)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    app.state.engine = engine
    app.state.factory = build_session_factory(engine)
    yield
    await engine.dispose()


def create_app() -> FastAPI:
    app = FastAPI(title="CARE RELAY", default_response_class=ORJSONResponse, lifespan=lifespan)
    app.state.settings = get_settings()
    app.include_router(health_router)
    app.include_router(perf_router)
    app.include_router(demo_router)
    app.include_router(voice_router)
    app.include_router(stream_router)
    app.include_router(fault_router)
    app.include_router(readiness_router)
    app.include_router(cases_router)
    app.include_router(cards_router)
    app.include_router(referrals_router)
    app.include_router(consent_router)
    app.include_router(doctor_router)
    app.include_router(clinic_router)
    return app
