from carerelay.agents.registry import AgentRegistry


def test_registry_exposes_explicit_overrides() -> None:
    registry = AgentRegistry({"fast": "fast-test", "reason": "reason-test"})
    assert registry.health()["fast"] == "fast-test"
    assert registry.health()["reason"] == "reason-test"
