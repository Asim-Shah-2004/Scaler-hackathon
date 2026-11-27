from carerelay.workers.facilities import FacilityGateway


def test_facility_gateway_acknowledges_delivery() -> None:
    result = FacilityGateway(10).acknowledge("payload-1")
    assert result["payload_id"] == "payload-1"
