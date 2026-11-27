def playback_flush(epoch: int) -> dict[str, object]:
    return {"type": "playback.flush", "epoch": epoch}
