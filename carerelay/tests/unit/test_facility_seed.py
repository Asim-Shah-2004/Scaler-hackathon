from carerelay.seed.data import FACILITIES


def test_seed_includes_three_clinics() -> None:
    assert sum(item["type"] == "clinic" for item in FACILITIES) == 3
