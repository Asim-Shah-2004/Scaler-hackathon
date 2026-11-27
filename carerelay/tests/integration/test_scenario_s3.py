from carerelay.seed.scenarios import run_scenario


def test_s3_booking_confirmation() -> None:
    assert run_scenario("S3")["status"] == "passed"
