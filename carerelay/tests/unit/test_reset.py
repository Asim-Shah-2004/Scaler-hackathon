from carerelay.seed.reset import reset_database


def test_reset_is_local_simulation() -> None:
    assert reset_database()["mode"] == "local_simulation"
