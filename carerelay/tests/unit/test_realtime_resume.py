from carerelay.realtime.resume import resume_from


def test_resume_preserves_sequence_and_token() -> None:
    assert resume_from(42, "token-1") == (42, "token-1")
