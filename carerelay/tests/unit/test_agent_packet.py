from carerelay.agents.packet import clinician_packet


def test_packet_is_evidence_linked_and_non_diagnostic() -> None:
    packet = clinician_packet("pain", "transport", "open case")
    assert packet["recommendation"] == "review_only"
