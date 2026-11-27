from carerelay.domain.case import CaseStatus


def test_case_status_is_open() -> None:
    assert CaseStatus.OPEN.value == "open"
