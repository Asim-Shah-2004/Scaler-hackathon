from app.providers.groq import shrink


def test_shrink_keeps_rules_and_last_message():
    payload = {
        "model": "m",
        "max_completion_tokens": 1200,
        "messages": [
            {"role": "system", "content": "RULES END" + "\n\nContext:\n" + "x" * 9000},
            {"role": "user", "content": "old"},
            {"role": "user", "content": "now"},
        ],
    }
    small = shrink(payload)
    assert small["messages"][0]["content"].startswith("RULES END")
    assert len(small["messages"][0]["content"]) < 2600
    assert [m["content"] for m in small["messages"][1:]] == ["now"]
    assert small["max_completion_tokens"] == 700
