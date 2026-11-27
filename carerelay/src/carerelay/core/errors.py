class CareRelayError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


class UnauthorizedError(CareRelayError):
    def __init__(self, message: str = "Unauthorized") -> None:
        super().__init__("unauthorized", message, 401)


class ForbiddenError(CareRelayError):
    def __init__(self, message: str = "Forbidden") -> None:
        super().__init__("forbidden", message, 403)


class NotFoundError(CareRelayError):
    def __init__(self, message: str = "Not found") -> None:
        super().__init__("not_found", message, 404)


class ConflictError(CareRelayError):
    def __init__(self, message: str = "Conflict") -> None:
        super().__init__("conflict", message, 409)


class ValidationError(CareRelayError):
    def __init__(self, message: str = "Validation error") -> None:
        super().__init__("validation_error", message, 422)


class ConsentRequiredError(CareRelayError):
    def __init__(self, message: str = "Consent required") -> None:
        super().__init__("consent_required", message, 403)
