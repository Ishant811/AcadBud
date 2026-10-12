"""Password hashing and login tokens.

New password hashes pre-hash with SHA-256 before bcrypt so valid passwords over
bcrypt's 72-byte input limit are handled without silent truncation. Legacy bcrypt
hashes remain verifiable and can be upgraded on a future password change.
"""
import base64
import hashlib
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from app.core.config import ACCESS_TOKEN_EXPIRE_MINUTES, ALGORITHM, get_secret_key

_HASH_PREFIX = "sha256bcrypt$"


def _password_material(password: str) -> bytes:
    digest = hashlib.sha256(password.encode("utf-8")).digest()
    # Base64 is printable ASCII and stays safely below bcrypt's 72-byte limit.
    return base64.b64encode(digest)


def hash_password(password: str) -> str:
    hashed = bcrypt.hashpw(_password_material(password), bcrypt.gensalt()).decode("utf-8")
    return f"{_HASH_PREFIX}{hashed}"


def verify_password(password: str, password_hash: str | None) -> bool:
    if not password_hash:
        return False
    try:
        if password_hash.startswith(_HASH_PREFIX):
            material = _password_material(password)
            encoded_hash = password_hash[len(_HASH_PREFIX):].encode("utf-8")
        else:
            # Compatibility with existing accounts that used direct bcrypt input.
            material = password.encode("utf-8")
            encoded_hash = password_hash.encode("utf-8")
        return bcrypt.checkpw(material, encoded_hash)
    except (ValueError, TypeError, UnicodeError):
        # Bad stored hashes or over-limit legacy inputs must fail closed, not 500.
        return False


def create_access_token(user_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    return jwt.encode(
        {"sub": str(user_id), "exp": expire},
        get_secret_key(),
        algorithm=ALGORITHM,
    )


def decode_access_token(token: str) -> int | None:
    """Return the user id inside a valid token, or None if it is bad or expired."""
    try:
        payload = jwt.decode(token, get_secret_key(), algorithms=[ALGORITHM])
        sub = payload.get("sub")
        if sub is None:
            return None
        return int(sub)
    except (jwt.PyJWTError, ValueError, TypeError):
        return None
