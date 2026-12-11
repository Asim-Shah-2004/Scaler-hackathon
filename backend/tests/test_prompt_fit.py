from app.agent.prompt import MODULES, fit, route, system_prompt, tokens
from app.voice.languages import resolve


def test_fit_keeps_newest_turns_within_token_budget():
    turns = [{"role": "user", "content": "word " * 80} for _ in range(10)]
    each = tokens(turns[0]["content"])
    kept = fit(turns, used=500, budget=500 + each * 3)
    assert kept == turns[-3:]
    assert fit(turns, used=0, budget=10**6) == turns


def test_indic_text_counts_more_tokens_per_char():
    assert tokens("माहवारी में दर्द") > tokens("pain in periods")


def test_route_picks_modules_from_words_and_screen():
    assert route("I missed my period", "", {"current_screen": "voice"}) == ["cycle", "voice"]
    assert "providers" in route("find a gynaecologist near me", "", {})
    assert route("hello", "", {"current_screen": "chat"}) == []
    assert "male" in route("hi", "", {"profile": {"gender": "male"}})


def test_small_prompt_keeps_output_format_last():
    small = system_prompt(resolve("en-IN"), {}, [])
    full = system_prompt(resolve("en-IN"), {})
    assert len(small) < len(full) / 2
    assert small.split("Context:")[0].rstrip().endswith("<your spoken reply>")
    assert all(name in MODULES for name in route("open my pdf and doctor", "", {}))
