from carerelay.voice.providers.local_sim import LocalSimulationProvider


def test_local_provider_declares_mode() -> None:
    assert LocalSimulationProvider().mode == "local_simulation"
