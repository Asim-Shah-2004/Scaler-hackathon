from app.store import Doc, DocumentStore


class ReminderMissing(Exception):
    pass


class ReminderConflict(Exception):
    pass


async def rename(store: DocumentStore, user_id: str, reminder_id: str, title: str) -> Doc:
    for _ in range(3):
        current = await store.get("reminders", reminder_id)
        if not current or current.get("user_id") != user_id or current.get("status") != "active":
            raise ReminderMissing
        updated = {**current, "title": title.strip()}
        if current == updated or await store.replace_if_current("reminders", current, updated):
            return updated
    raise ReminderConflict
