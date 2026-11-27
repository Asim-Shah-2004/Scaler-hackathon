from carerelay.core.ids import new_id


def test_new_id_has_prefix() -> None:
    assert new_id("case").startswith("case_")
