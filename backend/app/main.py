import asyncio
import logging
from contextlib import asynccontextmanager, suppress
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, ORJSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from app.api import (
    routes_app,
    routes_asha,
    routes_auth,
    routes_care,
    routes_coordinator,
    routes_me,
    routes_nutrition,
    routes_realtime,
    routes_vapi,
    routes_voice,
    routes_whatsapp,
)
from app.config import Settings, get_settings
from app.core import http
from app.services.container import Container, build_container

log = logging.getLogger("carerelay")
WARM_URLS = ("https://api.groq.com/openai/v1/models", "https://api.sarvam.ai/")


async def _warm() -> None:
    for url in WARM_URLS:
        with suppress(Exception):
            await http.client().head(url, timeout=3.0)


def create_app(settings: Settings | None = None, container: Container | None = None) -> FastAPI:
    settings = settings or get_settings()
    state = container or build_container(settings)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        await state.store.open()
        warm = asyncio.create_task(_warm())
        log.info("store=%s groq_keys=%d sarvam=%s", settings.store_backend, len(state.groq.pool), state.tts.configured)
        yield
        warm.cancel()
        await state.store.close()
        await http.close()

    app = FastAPI(title="CARE RELAY", version="1.0.0", default_response_class=ORJSONResponse, lifespan=lifespan)
    app.state.container = state
    origins = [origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["https://localhost", *origins],
        allow_methods=["*"],
        allow_headers=["*"],
    )
    for module in (
        routes_auth,
        routes_me,
        routes_care,
        routes_nutrition,
        routes_voice,
        routes_realtime,
        routes_vapi,
        routes_coordinator,
        routes_asha,
        routes_app,
        routes_whatsapp,
    ):
        app.include_router(module.router)

    @app.get("/v1/health")
    async def health() -> dict[str, object]:
        return {"status": "ok", "store": settings.store_backend, "groq_keys_healthy": state.groq.pool.healthy()}

    _mount_spa(app, Path(settings.static_dir))
    _mount_site(app, Path(settings.site_dir))
    return app


def _mount_spa(app: FastAPI, root: Path) -> None:
    index = root / "index.html"
    if not index.exists():
        return
    app.mount("/app/assets", StaticFiles(directory=root / "assets"), name="app-assets")
    base = root.resolve()
    files = {str(path.relative_to(base)) for path in base.rglob("*") if path.is_file()}

    @app.get("/app", include_in_schema=False)
    async def app_root() -> RedirectResponse:
        return RedirectResponse("/app/")

    @app.get("/app/{path:path}", include_in_schema=False)
    async def spa(path: str) -> FileResponse:
        if path in files:
            return FileResponse(base / path)
        return FileResponse(index, headers={"Cache-Control": "no-cache"})


def _mount_site(app: FastAPI, root: Path) -> None:
    if (root / "index.html").exists():
        app.mount("/", StaticFiles(directory=root, html=True), name="site")
        return

    @app.get("/", include_in_schema=False)
    async def home() -> RedirectResponse:
        return RedirectResponse("/app/")


app = create_app()
