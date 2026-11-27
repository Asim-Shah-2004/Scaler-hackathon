from carerelay.domain.card import CardStatus


def test_card_confirmable_state_exists() -> None:
    assert CardStatus.CONFIRMABLE.value == "confirmable"
