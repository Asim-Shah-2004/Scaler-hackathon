from dataclasses import dataclass

from app.config import Settings
from app.providers.groq import Groq
from app.providers.sarvam import Sarvam
from app.store import DocumentStore, build_store
from app.voice.stt import SpeechToText
from app.voice.tts import TextToSpeech


@dataclass
class Container:
    settings: Settings
    store: DocumentStore
    groq: Groq
    stt: SpeechToText
    tts: TextToSpeech


def build_container(settings: Settings, store: DocumentStore | None = None) -> Container:
    groq = Groq(settings.groq_keys, fallback_model=settings.llm_fallback_model)
    sarvam = Sarvam(settings.sarvam_api_key, settings.stt_model, settings.tts_model, settings.tts_speaker)
    return Container(
        settings=settings,
        store=store or build_store(settings),
        groq=groq,
        stt=SpeechToText(sarvam, groq, settings.whisper_model),
        tts=TextToSpeech(sarvam),
    )
