from carerelay.seed.data import FACILITIES


def test_seed_includes_two_hospitals() -> None:
    assert sum(item["type"] == "hospital" for item in FACILITIES) == 2
