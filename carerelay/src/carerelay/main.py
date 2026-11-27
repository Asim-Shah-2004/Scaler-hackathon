import uvicorn

from carerelay.config import get_settings


def run() -> None:
    settings = get_settings()
    uvicorn.run(
        "carerelay.api.app:create_app",
        host="0.0.0.0",
        port=settings.port,
        factory=True,
        reload=False,
        workers=1,
    )


if __name__ == "__main__":
    run()
