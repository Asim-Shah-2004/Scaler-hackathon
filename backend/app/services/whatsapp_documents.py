import hashlib
from base64 import b64decode, b64encode

from app.services import doctor_note
from app.store import Doc, DocumentStore

NOTE_LAYOUT = "clinical-summary-v1"


def version(note: Doc, user: Doc, *, legacy: bool = False) -> str:
    record = (note.get("created_at"), note.get("text"), user.get("name"))
    return hashlib.sha256(str(record if legacy else (*record, NOTE_LAYOUT)).encode()).hexdigest()


NOTE_PDFS = "doctor_note_pdfs"
NOTE_PDF_CHUNKS = "doctor_note_pdf_chunks"
PDF_MAX = 8_000_000
CHUNK_SIZE = 450_000


async def note_file(store: DocumentStore, note: Doc, user: Doc) -> Doc | None:
    key = version(note, user)
    pdf = await store.get(NOTE_PDFS, f"{user['id']}:{key}")
    if not pdf:
        return None
    return {
        "filename": "sakhi-doctor-note.pdf",
        "version": key,
        "mime": "application/pdf",
        "digest": pdf["digest"],
    }


async def save_note_pdf(store: DocumentStore, note: Doc, user: Doc, data: bytes) -> None:
    key = version(note, user)
    ident = f"{user['id']}:{key}"
    if await store.get(NOTE_PDFS, ident):
        return
    digest = hashlib.sha256(data).hexdigest()
    for index, offset in enumerate(range(0, len(data), CHUNK_SIZE)):
        await store.create_if_missing(
            NOTE_PDF_CHUNKS,
            {
                "id": f"{ident}:{digest}:{index}",
                "user_id": user["id"],
                "data": b64encode(data[offset : offset + CHUNK_SIZE]).decode(),
            },
        )
    await store.create_if_missing(
        NOTE_PDFS,
        {
            "id": ident,
            "user_id": user["id"],
            "digest": digest,
            "count": (len(data) + CHUNK_SIZE - 1) // CHUNK_SIZE,
        },
    )


async def sources(store: DocumentStore, user: Doc, kind: str) -> list[Doc]:
    notes = await store.find("care_notes", user_id=user["id"], limit=40)
    return sorted(
        (note for note in notes if note.get("kind") == kind and note.get("has_source")),
        key=lambda note: note.get("created_at", ""),
        reverse=True,
    )


async def photo_file(store: DocumentStore, user: Doc, note: Doc) -> Doc | None:
    source = await store.get("care_note_sources", note["id"])
    if not source or source.get("user_id") != user["id"]:
        return None
    mime = source.get("mime")
    if mime not in {"image/jpeg", "image/png"}:
        return None
    ext = "jpg" if mime == "image/jpeg" else "png"
    return {
        "filename": f"saved-{note['kind']}.{ext}",
        "version": hashlib.sha256(source["data"].encode()).hexdigest(),
        "mime": mime,
        "source_id": source["id"],
    }


async def read_file(store: DocumentStore, file: Doc) -> bytes | None:
    if source_id := file.get("source_id"):
        source = await store.get("care_note_sources", source_id)
        if (
            source
            and source.get("user_id") == file["user_id"]
            and source.get("mime") == file.get("mime")
            and hashlib.sha256(source["data"].encode()).hexdigest() == file["version"]
        ):
            return b64decode(source["data"])
        return None
    user = await store.get("users", file["user_id"])
    note = await doctor_note.latest(store, user) if user else None
    if not user or not note or file["version"] not in {version(note, user), version(note, user, legacy=True)}:
        return None
    ident = f"{user['id']}:{file['version']}"
    pdf = await store.get(NOTE_PDFS, ident)
    if not pdf or pdf["digest"] != file["digest"]:
        return None
    pieces = bytearray()
    for index in range(pdf["count"]):
        chunk = await store.get(NOTE_PDF_CHUNKS, f"{ident}:{pdf['digest']}:{index}")
        if not chunk:
            return None
        pieces.extend(b64decode(chunk["data"]))
    return bytes(pieces)
