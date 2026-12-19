import base64
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone

import jwt

PBKDF2_ITERATIONS = 260_000
JWT_ALGORITHM = "HS256"
DEFAULT_TOKEN_TTL_MINUTES = 720


def _b64encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")


def _b64decode(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + padding)


def hash_password(password: str) -> str:
    """Хеширует пароль алгоритмом PBKDF2-HMAC-SHA256 со случайной солью."""
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        PBKDF2_ITERATIONS,
    )
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${_b64encode(salt)}${_b64encode(digest)}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algorithm, iterations_raw, salt_raw, digest_raw = stored_hash.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        iterations = int(iterations_raw)
        salt = _b64decode(salt_raw)
        expected = _b64decode(digest_raw)
    except (ValueError, TypeError):
        return False

    actual = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        iterations,
    )
    return hmac.compare_digest(actual, expected)


def get_jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET") or os.getenv("ADMIN_API_TOKEN")
    if not secret:
        raise RuntimeError("JWT_SECRET is not configured")
    return secret


def get_token_ttl_minutes() -> int:
    try:
        value = int(os.getenv("JWT_EXPIRE_MINUTES", str(DEFAULT_TOKEN_TTL_MINUTES)))
    except ValueError:
        return DEFAULT_TOKEN_TTL_MINUTES
    return value if value > 0 else DEFAULT_TOKEN_TTL_MINUTES


def create_access_token(admin_id: int, username: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(admin_id),
        "username": username,
        "iat": now,
        "exp": now + timedelta(minutes=get_token_ttl_minutes()),
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict:
    return jwt.decode(
        token,
        get_jwt_secret(),
        algorithms=[JWT_ALGORITHM],
        options={"require": ["sub", "exp"]},
    )
