from carerelay.agents.normalizer import normalize_code_mix


def test_normalizer_maps_hinglish_terms() -> None:
    assert normalize_code_mix("doctor ne medicine prescribe ki") == "doctor ne medicine prescribe ki"
