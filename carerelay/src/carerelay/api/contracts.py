import json
from pathlib import Path

from carerelay.api.app import create_app


def export_contracts() -> Path:
    target = Path("contracts")
    target.mkdir(parents=True, exist_ok=True)
    app = create_app()
    (target / "openapi.json").write_text(json.dumps(app.openapi(), indent=2), encoding="utf-8")
    return target


if __name__ == "__main__":
    export_contracts()
