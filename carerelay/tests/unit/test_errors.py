from carerelay.core.errors import ValidationError


def test_validation_error_class() -> None:
    assert str(ValidationError("bad")) == "bad"
