def resume_from(last_seq: int, resume_token: str) -> tuple[int, str]:
    if not resume_token:
        return last_seq, ""
    return last_seq, resume_token
