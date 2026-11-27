from app.providers.keypool import KeyPool


def test_rotates_keys_round_robin():
    pool = KeyPool(["a", "b", "c"])
    assert [pool.order()[0] for _ in range(4)] == ["a", "b", "c", "a"]


def test_resting_keys_move_to_back():
    pool = KeyPool(["a", "b", "c"])
    pool.rest("a", 30)
    assert pool.order() == ["b", "c", "a"]
    assert pool.healthy() == 2


def test_deduplicates_and_drops_empty_keys():
    assert len(KeyPool(["a", "", "a", "b"])) == 2
