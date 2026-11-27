from dataclasses import dataclass


@dataclass(frozen=True)
class ResolvedModels:
    stt: str = "whisper-large-v3-turbo"
    fast: str = "llama-3.1-8b-instant"
    reason: str = "llama-3.3-70b-versatile"
    guard: str = "llama-3.1-8b-instant"
    tts: str = "playai-tts"


class AgentRegistry:
    def __init__(self, overrides: dict[str, str] | None = None) -> None:
        values = overrides or {}
        self.models = ResolvedModels(
            stt=values.get("stt", "whisper-large-v3-turbo"),
            fast=values.get("fast", "llama-3.1-8b-instant"),
            reason=values.get("reason", "llama-3.3-70b-versatile"),
            guard=values.get("guard", "llama-3.1-8b-instant"),
            tts=values.get("tts", "playai-tts"),
        )

    def health(self) -> dict[str, str]:
        return {
            "stt": self.models.stt,
            "fast": self.models.fast,
            "reason": self.models.reason,
            "guard": self.models.guard,
            "tts": self.models.tts,
        }
