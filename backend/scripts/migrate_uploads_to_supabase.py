"""Upload existing backend/uploads images to the configured Supabase bucket.

Run from backend/ after setting SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY:
  python -m scripts.migrate_uploads_to_supabase

Files keep their existing content-hash filenames, so questions.image values do
not need to change. This copies files; it does not delete the local originals.
"""
from pathlib import Path

from app.core.config import SUPABASE_STORAGE_CONFIGURED, SUPABASE_STORAGE_BUCKET, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL, UPLOAD_DIR
from app.services.images import is_valid_image_name


def main() -> None:
    if not SUPABASE_STORAGE_CONFIGURED:
        raise SystemExit("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.")
    try:
        from supabase import create_client
    except ImportError as exc:
        raise SystemExit("Install requirements.txt first (includes supabase).") from exc

    bucket = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).storage.from_(SUPABASE_STORAGE_BUCKET)
    files = [path for path in Path(UPLOAD_DIR).iterdir() if path.is_file() and is_valid_image_name(path.name)] if Path(UPLOAD_DIR).exists() else []
    for path in files:
        extension = path.suffix.lower()
        content_type = {".png": "image/png", ".jpg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp"}[extension]
        bucket.upload(path.name, path.read_bytes(), {"content-type": content_type, "upsert": "true"})
        print(f"Uploaded {path.name}")
    print(f"Done. Uploaded {len(files)} image(s); local files were kept.")


if __name__ == "__main__":
    main()
