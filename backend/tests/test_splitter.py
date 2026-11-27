from app.agent.splitter import ReplySplitter


def feed_all(text: str) -> tuple[str, ReplySplitter]:
    splitter = ReplySplitter()
    spoken = "".join(splitter.feed(text[i : i + 2]) for i in range(0, len(text), 2)) + splitter.finish()
    return spoken, splitter


def test_separates_speech_from_actions_json():
    spoken, splitter = feed_all('ठीक है।\n###\n{"actions":[{"type":"cancel_card","card_id":"c1"}]}')
    assert spoken.strip() == "ठीक है।"
    assert splitter.actions() == {"actions": [{"type": "cancel_card", "card_id": "c1"}]}


def test_never_speaks_partial_marker_or_fences():
    spoken, splitter = feed_all('Hello there\n###\n```json\n{"actions":[]}\n```')
    assert "#" not in spoken and "`" not in spoken
    assert splitter.actions() == {"actions": []}


def test_missing_marker_means_no_actions():
    spoken, splitter = feed_all("Just talking")
    assert spoken == "Just talking"
    assert splitter.actions() == []
