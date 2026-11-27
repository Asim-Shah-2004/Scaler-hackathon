import base64
from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CARERELAY_", env_file=".env", extra="ignore")

    env: str = "local"
    database_url: str = "sqlite+aiosqlite:///./carerelay.db"
    voice_provider: Literal["groq", "local_sim", "gemini_live"] = "local_sim"
    groq_api_key: str = ""
    gemini_api_key: str = ""
    jwt_secret: str = "dev-only-change-in-production-32bytes"
    master_key: str = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
    log_level: str = "INFO"
    port: int = 8000
    worker_inprocess: bool = True
    groq_base_url: str = "https://api.groq.com/openai/v1"
    groq_stt_model_override: str = ""
    groq_fast_model_override: str = ""
    groq_reason_model_override: str = ""
    groq_guard_model_override: str = ""
    groq_tts_model_override: str = ""
    quiet_hours_start: int = 21
    quiet_hours_end: int = 8
    max_request_bytes: int = 1_048_576
    rate_limit_per_min: int = 240

    def master_key_bytes(self) -> bytes:
        raw = base64.b64decode(self.master_key)
        if len(raw) != 32:
            raise ValueError("Master key must decode to 32 bytes")
        return raw


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
