from app.agent.splitter import ReplySplitter


def feed_all(text: str) -> tuple[str, ReplySplitter]:
    splitter = ReplySplitter()
    spoken = "".join(splitter.feed(text[i : i + 2]) for i in range(0, len(text), 2)) + splitter.finish()
    return spoken, splitter


def test_actions_first_then_speech():
    spoken, splitter = feed_all('{"actions":[{"type":"cancel_card","card_id":"c1"}]}\n###\nठीक है।')
    assert spoken.strip() == "ठीक है।"
    assert splitter.actions() == {"actions": [{"type": "cancel_card", "card_id": "c1"}]}


def test_actions_ready_as_soon_as_marker_arrives():
    splitter = ReplySplitter()
    splitter.feed('{"actions":[]}\n#')
    assert splitter.actions_pending() is False
    splitter.feed("##\nHel")
    assert splitter.actions_pending() is True
    assert splitter.actions_pending() is False


def test_fenced_json_is_never_spoken():
    spoken, splitter = feed_all('```json\n{"actions":[]}\n```\n###\nHello there')
    assert spoken.strip() == "Hello there"
    assert splitter.actions() == {"actions": []}


def test_plain_speech_without_format():
    spoken, splitter = feed_all("Just talking")
    assert spoken == "Just talking"
    assert splitter.actions() == []


def test_actions_survive_trailing_junk_after_the_mark():
    splitter = ReplySplitter()
    splitter.feed('{"actions":[{"type":"set_reminder","title":"Iron","times":["21:00"]}]}"}###"}')
    splitter.finish()
    assert splitter.actions()["actions"][0]["title"] == "Iron"


def test_preserves_reply_when_model_omits_separator():
    spoken, splitter = feed_all('{"actions":[]}\nHere is the result.')
    assert spoken == splitter.spoken == "Here is the result."
    assert splitter.actions() == {"actions": []}
