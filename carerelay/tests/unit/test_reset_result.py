from carerelay.seed.reset import reset_database


def test_reset_status_is_reset() -> None:
    assert reset_database()["status"] == "reset"
