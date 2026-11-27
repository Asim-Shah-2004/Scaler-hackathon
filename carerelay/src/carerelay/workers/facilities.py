class FacilityGateway:
    def __init__(self, latency_ms: int = 0) -> None:
        self.latency_ms = latency_ms

    def acknowledge(self, payload_id: str) -> dict[str, str]:
        return {"payload_id": payload_id, "delivered": "true"}
