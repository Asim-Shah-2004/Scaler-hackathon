import re


def segment_text(text: str) -> list[str]:
    pieces = re.findall(r"[^.!?]+[.!?]|[^.!?]+$", text)
    return [piece.strip() for piece in pieces if piece.strip()]
