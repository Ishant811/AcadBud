"""Validate, save and delete question images.

Local development stores files in backend/uploads/. When Supabase Storage
credentials are configured, the same content-hash filenames are stored in the
configured bucket. The database stores only the filename, not a machine path.
"""
import hashlib
import re
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import (
    MAX_IMAGE_BYTES,
    get_image_url,
    SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_STORAGE_BUCKET,
    SUPABASE_STORAGE_CONFIGURED,
    SUPABASE_URL,
    UPLOAD_DIR,
)
from app.models import Question
from app.services.image_validation import ImageDecodeError, validate_image

IMAGE_NAME_PATTERN = r"^[a-f0-9]{32}\.(png|jpg|gif|webp)$"
_IMAGE_NAME = re.compile(IMAGE_NAME_PATTERN)


class ImageError(Exception):
    """The picture cannot be accepted or storage operation failed."""


class ImageStorageError(ImageError):
    """Storage is temporarily unavailable; input validation is separate."""


class ImageValidationUnavailable(ImageError):
    """The validation service could not run; retry may succeed."""


def detect_extension(data: bytes) -> str | None:
    """Work out the real picture type from the first bytes of the file."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def _storage_client():
    if not SUPABASE_STORAGE_CONFIGURED:
        return None
    try:
        from supabase import create_client
    except ImportError as exc:  # pragma: no cover - exercised in deployment setup
        raise ImageError("Install the supabase Python package to use Supabase Storage") from exc
    return create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).storage.from_(SUPABASE_STORAGE_BUCKET)


def image_url(name: str | None) -> str | None:
    """Return the public URL for an image, or a local API-relative URL."""
    return get_image_url(name)


def save_image(data: bytes, upload_dir: Path | None = None) -> str:
    """Validate and store image bytes; return a stable hash filename."""
    if not data:
        raise ImageError("The file is empty")
    if len(data) > MAX_IMAGE_BYTES:
        raise ImageError("The picture is larger than 5 MB")
    extension = detect_extension(data)
    if extension is None:
        raise ImageError("Only PNG, JPEG, GIF and WEBP pictures are allowed")
    try:
        decoded_extension = validate_image(data)
    except ImageDecodeError as exc:
        error = ImageValidationUnavailable if exc.unavailable else ImageError
        raise error(str(exc)) from exc
    if decoded_extension != extension:
        raise ImageError("The picture format does not match its file signature")
    name = f"{hashlib.sha256(data).hexdigest()[:32]}.{extension}"

    # Explicit upload_dir is used by local tests/tools. In normal app operation,
    # configured Supabase Storage takes precedence.
    if SUPABASE_STORAGE_CONFIGURED and upload_dir is None:
        try:
            client = _storage_client()
            client.upload(
                name,
                data,
                {"content-type": {"png": "image/png", "jpg": "image/jpeg", "gif": "image/gif", "webp": "image/webp"}[extension], "upsert": "true"},
            )
        except Exception as exc:
            raise ImageStorageError("Image storage is unavailable. Please try again later.") from exc
        return name

    directory = Path(upload_dir or UPLOAD_DIR)
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / name
    if not path.exists():
        path.write_bytes(data)
    return name


def is_valid_image_name(name: str) -> bool:
    return bool(_IMAGE_NAME.fullmatch(name))


def image_exists(name: str, upload_dir: Path | None = None) -> bool:
    if not is_valid_image_name(name):
        return False
    if SUPABASE_STORAGE_CONFIGURED and upload_dir is None:
        try:
            _storage_client().download(name)
            return True
        except Exception:
            return False
    return (Path(upload_dir or UPLOAD_DIR) / name).is_file()


def delete_image_if_unused(db: Session, name: str | None, upload_dir: Path | None = None) -> None:
    """Remove an image only after no question record references it."""
    if not name or not is_valid_image_name(name):
        return
    if db.scalars(select(Question.id).where(Question.image == name)).first() is not None:
        return
    if SUPABASE_STORAGE_CONFIGURED and upload_dir is None:
        try:
            _storage_client().remove([name])
        except Exception:
            # Do not make a successful question deletion appear to fail solely
            # because storage cleanup failed; deployment logs can be used to retry.
            import logging
            logging.getLogger(__name__).warning("Could not delete unused Supabase image %s", name)
        return
    path = Path(upload_dir or UPLOAD_DIR) / name
    if path.is_file():
        path.unlink()
