from pydantic import BaseModel


class ExtractedTurn(BaseModel):
    concern: str = ""
    barrier_category: str = ""
    callback_window: str = ""
    language: str = "hi"


def extract_final(text: str, language: str = "hi") -> ExtractedTurn:
    normalized = text.lower()
    barrier = "transport" if any(word in normalized for word in ("hospital", "jana", "travel")) else ""
    return ExtractedTurn(concern=text, barrier_category=barrier, language=language)
