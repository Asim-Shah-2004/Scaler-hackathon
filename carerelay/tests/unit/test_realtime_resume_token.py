from carerelay.realtime.resume import resume_from


def test_resume_without_token_keeps_sequence() -> None:
    assert resume_from(9, "") == (9, "")
