from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(".env", "../.env"), extra="ignore")

    app_env: str = "local"
    groq_api_keys: str = ""
    sarvam_api_key: str = ""
    llm_model: str = "openai/gpt-oss-20b"
    llm_fallback_model: str = "openai/gpt-oss-120b"
    vision_model: str = "qwen/qwen3.8-27b"
    stt_model: str = "saaras:v3"
    speech_realtime: bool = False
    whisper_model: str = "whisper-large-v3-turbo"
    tts_model: str = "bulbul:v3"
    tts_speaker: str = ""
    session_secret: str = "local-dev-only-session-secret-change-me"
    firebase_project_id: str = ""
    firebase_api_key: str = ""
    firebase_auth_domain: str = ""
    firebase_app_id: str = ""
    demo_login: bool = True
    demo_otp: str = "123456"
    demo_phones: str = ""
    coordinator_phones: str = "+919000000001"
    asha_phones: str = "+919000000003"
    store_backend: str = "sqlite"
    sqlite_path: str = "data/carerelay.db"
    cors_origins: str = ""
    static_dir: str = "static"
    site_dir: str = "site"
    apk_manifest_url: str = ""
    google_places_api_key: str = ""
    google_maps_browser_key: str = ""
    whatsapp_number: str = ""
    whatsapp_webhook_url: str = ""
    twilio_auth_token: str = ""
    vapi_enabled: bool = False
    vapi_api_key: str = ""
    vapi_public_key: str = ""
    vapi_org_id: str = ""
    vapi_web_origins: str = ""
    vapi_guest_only: bool = False
    vapi_assistant_id: str = ""
    vapi_phone_number: str = ""
    vapi_server_secret: str = ""
    vapi_outbound_number_id: str = ""
    vapi_booking_assistant_id: str = ""
    demo_clinic_phone: str = ""
    demo_clinic_alternates: str = ""
    vapi_patient_callback: bool = False

    @property
    def vapi_can_sign(self) -> bool:
        return bool(self.vapi_api_key and self.vapi_org_id and self.vapi_origins)

    @property
    def vapi_origins(self) -> list[str]:
        return [origin.strip().rstrip("/") for origin in self.vapi_web_origins.split(",") if origin.strip()]

    @property
    def vapi_ready(self) -> bool:
        return (
            self.vapi_enabled
            and bool(self.vapi_assistant_id and (self.vapi_public_key or self.vapi_can_sign))
            and len(self.vapi_server_secret.encode()) >= 32
        )

    @property
    def groq_keys(self) -> list[str]:
        return [key.strip() for key in self.groq_api_keys.split(",") if key.strip()]

    @property
    def coordinators(self) -> set[str]:
        return {phone.strip() for phone in self.coordinator_phones.split(",") if phone.strip()}

    @property
    def ashas(self) -> set[str]:
        return {phone.strip() for phone in self.asha_phones.split(",") if phone.strip()}

    @property
    def demo_numbers(self) -> set[str]:
        return {phone.strip() for phone in self.demo_phones.split(",") if phone.strip()}

    @property
    def firebase_enabled(self) -> bool:
        return all((self.firebase_project_id, self.firebase_api_key, self.firebase_auth_domain, self.firebase_app_id))


@lru_cache
def get_settings() -> Settings:
    return Settings()
