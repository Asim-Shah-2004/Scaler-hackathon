from carerelay.agents.registry import AgentRegistry


def test_registry_health_contains_all_roles() -> None:
    assert set(AgentRegistry().health()) == {"stt", "fast", "reason", "guard", "tts"}
