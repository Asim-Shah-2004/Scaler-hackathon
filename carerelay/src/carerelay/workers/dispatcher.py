class OutboxDispatcher:
    def __init__(self) -> None:
        self.delivered: set[str] = set()

    def dispatch(self, idempotency_key: str) -> bool:
        if idempotency_key in self.delivered:
            return False
        self.delivered.add(idempotency_key)
        return True
