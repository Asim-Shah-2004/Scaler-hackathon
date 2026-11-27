def unclear_span(text: str, confidence: float) -> str:
    if confidence >= 0.75:
        return text
    return f"Sirf {text} dobara bataiye"
