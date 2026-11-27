from carerelay.seed.data import seed_facilities


def test_seed_has_fictional_facilities() -> None:
    facilities = seed_facilities()
    assert len(facilities) == 5
    assert {facility["type"] for facility in facilities} == {"hospital", "clinic"}
