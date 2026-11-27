def segment_text(text: str) -> list[str]:
    pieces = [piece.strip() for piece in text.replace("?", "?|").replace("!", "!|").split("|")]
    return [piece for piece in pieces if piece]
