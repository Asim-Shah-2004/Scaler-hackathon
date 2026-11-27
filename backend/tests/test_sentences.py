from app.voice.sentences import SentenceBuffer


def stream(text: str, step: int = 3) -> list[str]:
    buffer = SentenceBuffer()
    chunks: list[str] = []
    for index in range(0, len(text), step):
        chunks += buffer.feed(text[index : index + step])
    return chunks + buffer.flush()


def test_splits_on_hindi_danda_and_question_mark():
    assert stream("आपका दर्द कब से है? मैं आपकी मदद करूँगी। ठीक है") == [
        "आपका दर्द कब से है?",
        "मैं आपकी मदद करूँगी।",
        "ठीक है",
    ]


def test_first_long_sentence_is_cut_at_comma_for_fast_audio():
    chunks = stream("नमस्ते सुनीता, आप पुणे में रहती हैं और पिछले चार महीने से periods अनियमित हैं।")
    assert chunks[0] == "नमस्ते सुनीता,"
    assert "".join(chunks).replace(" ", "") .startswith("नमस्तेसुनीता,")


def test_short_fragments_are_merged():
    assert stream("Ok. Thank you very much for telling me.") == ["Ok. Thank you very much for telling me."]
