def retry_delay(attempt: int) -> float:
    return min(60.0, float(2**attempt))
