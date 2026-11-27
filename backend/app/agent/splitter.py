import orjson

MARK = "###"


class ReplySplitter:
    def __init__(self) -> None:
        self.text = ""
        self._emitted = 0
        self._split: int | None = None

    def feed(self, delta: str) -> str:
        self.text += delta
        if self._split is not None:
            return ""
        index = self.text.find(MARK)
        if index >= 0:
            self._split = index
            return self._take(index)
        return self._take(len(self.text.rstrip("#`")))

    def finish(self) -> str:
        if self._split is None:
            self._split = len(self.text)
        return self._take(self._split)

    @property
    def spoken(self) -> str:
        return self.text[: self._split if self._split is not None else len(self.text)].strip()

    def actions(self) -> object:
        if self._split is None or self._split >= len(self.text):
            return []
        tail = self.text[self._split + len(MARK) :]
        start, end = tail.find("{"), tail.rfind("}")
        if start < 0 or end <= start:
            return []
        try:
            return orjson.loads(tail[start : end + 1])
        except orjson.JSONDecodeError:
            return []

    def _take(self, until: int) -> str:
        if until <= self._emitted:
            return ""
        chunk = self.text[self._emitted : until]
        self._emitted = until
        return chunk
