from typing import Any, Protocol

Doc = dict[str, Any]


class DocumentStore(Protocol):
    async def open(self) -> None: ...

    async def close(self) -> None: ...

    async def get(self, collection: str, doc_id: str) -> Doc | None: ...

    async def put(self, collection: str, doc: Doc) -> Doc: ...

    async def delete(self, collection: str, doc_id: str) -> None: ...

    async def find(
        self,
        collection: str,
        *,
        user_id: str | None = None,
        status: str | None = None,
        limit: int = 100,
    ) -> list[Doc]: ...
