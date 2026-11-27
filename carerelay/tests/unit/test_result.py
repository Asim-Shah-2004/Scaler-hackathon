from carerelay.core.result import Ok


def test_success_result() -> None:
    assert Ok("ok").is_ok()
