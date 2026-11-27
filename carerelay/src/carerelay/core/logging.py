import logging
import sys
from contextvars import ContextVar

import orjson

correlation_id_var: ContextVar[str] = ContextVar("correlation_id", default="none")

_BLOCKED_KEYS = frozenset(
    {"transcript", "symptom", "symptoms", "audio", "phone", "address", "name", "text", "raw"}
)


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            "level": record.levelname,
            "logger": record.name,
            "event": record.getMessage(),
            "correlation_id": correlation_id_var.get(),
        }
        extra = getattr(record, "fields", None)
        if isinstance(extra, dict):
            for k, v in extra.items():
                if str(k).lower() not in _BLOCKED_KEYS:
                    payload[str(k)] = v
        return orjson.dumps(payload).decode("utf-8")


def configure_logging(level: str = "INFO") -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger("carerelay")
    root.handlers.clear()
    root.addHandler(handler)
    root.setLevel(getattr(logging, level.upper(), logging.INFO))
    root.propagate = False


def get_logger(name: str) -> logging.Logger:
    return logging.getLogger(f"carerelay.{name}")


def log_event(logger: logging.Logger, level: int, event: str, **fields: object) -> None:
    logger.log(level, event, extra={"fields": fields})
