from datetime import UTC, datetime, timedelta

import jwt

from carerelay.config import get_settings
from carerelay.domain.roles import Role


def create_token(subject: str, role: Role, expires_minutes: int = 30) -> str:
    secret = get_settings().jwt_secret
    payload = {
        "sub": subject,
        "role": role.value,
        "exp": datetime.now(UTC) + timedelta(minutes=expires_minutes),
    }
    return jwt.encode(payload, secret, algorithm="HS256")


def verify_token(token: str) -> tuple[str, Role]:
    payload = jwt.decode(token, get_settings().jwt_secret, algorithms=["HS256"])
    subject = str(payload["sub"])
    role = Role(str(payload["role"]))
    return subject, role
