LEXICON = ("PCOS", "period", "medicine", "prescribe")


def normalize_code_mix(text: str) -> str:
    words = text.split()
    normalized = [word.lower() if word.lower() in {item.lower() for item in LEXICON} else word for word in words]
    return " ".join(normalized)
