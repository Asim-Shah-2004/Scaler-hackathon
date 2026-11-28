import json

import orjson

MARK = "###"


class ReplySplitter:
    def __init__(self) -> None:
        self.text = ""
        self._emitted = 0
        self._split: int | None = None
        self._speech_only = False
        self._actions_ready = False

    def feed(self, delta: str) -> str:
        self.text += delta
        if self._split is None and not self._speech_only:
            self._detect()
        if self._speech_only:
            return self._take(len(self.text.rstrip("#`")))
        if self._split is None:
            return ""
        return self._take(len(self.text.rstrip("#`")))

    def finish(self) -> str:
        if self._split is None and not self._speech_only:
            self._speech_only = not self.text.lstrip().startswith(("{", "`"))
        return self._take(len(self.text)) if self._split is not None or self._speech_only else ""

    def actions_pending(self) -> bool:
        if self._split is None or self._actions_ready:
            return False
        self._actions_ready = True
        return True

    @property
    def spoken(self) -> str:
        if self._speech_only:
            return self.text.strip().strip("#`").strip()
        return self.text[self._split + len(MARK) :].strip() if self._split is not None else ""

    def actions(self) -> object:
        head = self.text[: self._split] if self._split is not None else ("" if self._speech_only else self.text)
        start, end = head.find("{"), head.rfind("}")
        if start < 0 or end <= start:
            return self._recover()
        try:
            return orjson.loads(head[start : end + 1])
        except orjson.JSONDecodeError:
            return self._recover()

    def _recover(self) -> object:
        start = self.text.find("{")
        if start < 0:
            return []
        try:
            return json.JSONDecoder().raw_decode(self.text[start:])[0]
        except ValueError:
            return []

    def _detect(self) -> None:
        stripped = self.text.lstrip()
        if not stripped:
            return
        if not stripped.startswith(("{", "`")):
            self._speech_only = True
            return
        index = self.text.find(MARK)
        if index >= 0:
            self._split = index
            self._emitted = index + len(MARK)

    def _take(self, until: int) -> str:
        if until <= self._emitted:
            return ""
        chunk = self.text[self._emitted : until]
        self._emitted = until
        return chunk
