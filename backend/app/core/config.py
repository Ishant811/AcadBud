"""Settings read from environment variables (and from backend/.env)."""
import os
from pathlib import Path
from urllib.parse import parse_qsl, quote, urlencode, urlparse, urlunparse

from dotenv import load_dotenv
from app.core.production import validate_database_tls, validate_production_origins, validate_provider_url
from app.core.parser_sandbox import configured_parser_mode

BACKEND_DIR = Path(__file__).resolve().parents[2]

# Explicit path, so it works no matter which folder you start the server from.
load_dotenv(BACKEND_DIR / ".env")

def normalize_database_url(url: str) -> str:
    """Normalize Supabase URLs for SQLAlchemy + psycopg 3."""
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    if not url.startswith("postgresql+psycopg://"):
        return url
    parts = urlparse(url)
    # pgbouncer=true is not a libpq/psycopg connection parameter. Pooler
    # compatibility is configured with psycopg's prepare_threshold instead.
    query = [(key, value) for key, value in parse_qsl(parts.query, keep_blank_values=True)
             if key.lower() != "pgbouncer"]
    return urlunparse(parts._replace(query=urlencode(query)))


APP_ENV = os.getenv("APP_ENV", "development").strip().lower()
if APP_ENV not in {"development", "test", "production"}:
    raise RuntimeError("APP_ENV must be development, test or production. Use production for hosted staging environments.")
PARSER_SANDBOX_MODE = configured_parser_mode(APP_ENV, os.getenv("PARSER_SANDBOX_MODE"))
_raw_database_url = os.getenv("DATABASE_URL", "").strip()
if APP_ENV == "production" and not _raw_database_url:
    raise RuntimeError("DATABASE_URL is required when APP_ENV=production; refusing to start on an implicit local SQLite database.")
DATABASE_URL = normalize_database_url(
    _raw_database_url or f"sqlite:///{BACKEND_DIR / 'acadbud.db'}"
)
if APP_ENV == "production" and DATABASE_URL.startswith("sqlite:"):
    raise RuntimeError("SQLite is not supported for production AcadBud deployments. Configure Supabase PostgreSQL in DATABASE_URL.")
if APP_ENV == "production":
    validate_database_tls(DATABASE_URL)
# NullPool is suitable for serverless functions. Long-lived hosts can choose
# DATABASE_POOL_MODE=default to reuse database connections.
DATABASE_POOL_MODE = os.getenv("DATABASE_POOL_MODE", "null").strip().lower()

# Supabase Storage is optional for local development. When configured, uploaded
# question images live in object storage rather than the backend filesystem.
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
# Prefer the current publishable-key name. ANON_KEY remains supported for
# projects that have not renamed their Supabase browser/API key yet.
SUPABASE_PUBLISHABLE_KEY = (
    os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip()
    or os.getenv("SUPABASE_ANON_KEY", "").strip()
)
SUPABASE_ANON_KEY = SUPABASE_PUBLISHABLE_KEY  # backward-compatible alias
# Use asymmetric signing keys/JWKS where available. This server-only fallback is
# for Supabase projects that still use the legacy HS256 JWT signer.
SUPABASE_JWT_SECRET = os.getenv("SUPABASE_JWT_SECRET", "").strip()
SUPABASE_JWT_AUDIENCE = os.getenv("SUPABASE_JWT_AUDIENCE", "authenticated").strip() or "authenticated"
SUPABASE_AUTH_ISSUER = (
    os.getenv("SUPABASE_AUTH_ISSUER", "").strip().rstrip("/")
    or (f"{SUPABASE_URL}/auth/v1" if SUPABASE_URL else "")
)
SUPABASE_AUTH_JWKS_URL = (
    os.getenv("SUPABASE_AUTH_JWKS_URL", "").strip()
    or (f"{SUPABASE_AUTH_ISSUER}/.well-known/jwks.json" if SUPABASE_AUTH_ISSUER else "")
)
AUTH_MODE = os.getenv("AUTH_MODE", "legacy").strip().lower()
if AUTH_MODE not in {"legacy", "hybrid", "supabase"}:
    raise RuntimeError("AUTH_MODE must be 'legacy', 'hybrid', or 'supabase'.")
SUPABASE_AUTH_CONFIGURED = bool(SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY and SUPABASE_AUTH_ISSUER)
if AUTH_MODE in {"hybrid", "supabase"} and not SUPABASE_AUTH_CONFIGURED:
    raise RuntimeError(
        "AUTH_MODE=hybrid/supabase requires SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY "
        "(or SUPABASE_ANON_KEY for older projects)."
    )
if AUTH_MODE == "supabase" and not SUPABASE_AUTH_JWKS_URL and not SUPABASE_JWT_SECRET:
    raise RuntimeError("AUTH_MODE=supabase requires a Supabase Auth JWKS URL or legacy JWT secret.")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
SUPABASE_STORAGE_BUCKET = os.getenv("SUPABASE_STORAGE_BUCKET", "question-images").strip()

# Public-form anti-abuse controls. In production, Turnstile is required by default;
# leave it optional only for local development or explicitly controlled test envs.
TURNSTILE_SECRET_KEY = os.getenv("TURNSTILE_SECRET_KEY", "").strip()
TURNSTILE_REQUIRED = os.getenv(
    "TURNSTILE_REQUIRED", "true" if APP_ENV == "production" else "false"
).strip().lower() in {"1", "true", "yes", "on"}
TURNSTILE_EXPECTED_HOSTNAMES = {
    item.strip().lower().rstrip(".")
    for item in os.getenv("TURNSTILE_EXPECTED_HOSTNAMES", "").split(",")
    if item.strip()
}
# Only enable forwarded-IP parsing when the API is behind a trusted reverse proxy
# that overwrites (rather than appends to) X-Forwarded-For.
TRUST_PROXY_HEADERS = os.getenv("TRUST_PROXY_HEADERS", "false").strip().lower() in {"1", "true", "yes", "on"}
SUPABASE_STORAGE_CONFIGURED = bool(SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)
if SUPABASE_SERVICE_ROLE_KEY and not SUPABASE_URL:
    raise RuntimeError("SUPABASE_SERVICE_ROLE_KEY requires SUPABASE_URL.")
if APP_ENV == "production" and not SUPABASE_STORAGE_CONFIGURED:
    raise RuntimeError(
        "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in production "
        "so question images use persistent Supabase Storage."
    )

# Deprecated compatibility setting. Schema creation/mutation is never performed
# by application startup; use `alembic upgrade head` in every environment.
# Kept temporarily so older .env files do not fail parsing, but intentionally ignored.
AUTO_CREATE_SCHEMA = False

_cors_value = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
CORS_ORIGINS = [origin.strip() for origin in _cors_value.split(",") if origin.strip()]
if APP_ENV == "production":
    validate_production_origins(CORS_ORIGINS)
    validate_provider_url(SUPABASE_URL, "SUPABASE_URL", origin_only=True)
    if AUTH_MODE in {"hybrid", "supabase"}:
        validate_provider_url(SUPABASE_AUTH_ISSUER, "SUPABASE_AUTH_ISSUER")
        validate_provider_url(SUPABASE_AUTH_JWKS_URL, "SUPABASE_AUTH_JWKS_URL")
    if TURNSTILE_REQUIRED and (not TURNSTILE_SECRET_KEY or not TURNSTILE_EXPECTED_HOSTNAMES):
        raise RuntimeError("Required Turnstile needs TURNSTILE_SECRET_KEY and TURNSTILE_EXPECTED_HOSTNAMES before production startup.")

UPLOAD_DIR = BACKEND_DIR / "uploads"  # local question images are saved here


def get_image_url(name: str | None) -> str | None:
    """Return the browser URL for an image stored locally or in Supabase."""
    if not name:
        return None
    if SUPABASE_STORAGE_CONFIGURED:
        return f"{SUPABASE_URL}/storage/v1/object/public/{quote(SUPABASE_STORAGE_BUCKET)}/{quote(name)}"
    return f"/uploads/{name}"
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7 days

MIN_SECRET_LENGTH = 32
_PLACEHOLDER_KEYS = {
    "",
    "changeme",
    "dev-secret-change-me",
    "replace-with-a-long-random-string",
}
_PLACEHOLDER_KEY_MARKERS = ("replace_with", "replace-with", "your-secret", "change-me", "example-secret")


def get_secret_key() -> str:
    """Return the key that signs login tokens, or refuse if it is missing or weak.

    The server calls this at startup, so it will not run with a guessable key
    (anyone who knows the key could forge a login token for any user).
    """
    key = os.getenv("SECRET_KEY", "").strip()
    normalized_key = key.lower()
    if normalized_key in _PLACEHOLDER_KEYS or any(marker in normalized_key for marker in _PLACEHOLDER_KEY_MARKERS) or len(key) < MIN_SECRET_LENGTH:
        raise RuntimeError(
            "SECRET_KEY is missing or too weak. Create backend/.env with a line:\n"
            "  SECRET_KEY=<at least 32 random characters>\n"
            "You can generate one with:\n"
            "  python -c \"import secrets; print(secrets.token_hex(32))\""
        )
    return key

# AI/PDF settings. The Gemini key is read only by the backend; never expose it to Vite.
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()
AI_DAILY_REQUEST_LIMIT = max(1, int(os.getenv("AI_DAILY_REQUEST_LIMIT", "20")))
AI_CACHE_TTL_HOURS = max(1, int(os.getenv("AI_CACHE_TTL_HOURS", "24")))
AI_MAX_INPUT_CHARS = max(1000, int(os.getenv("AI_MAX_INPUT_CHARS", "12000")))
_pdf_dir = Path(os.getenv("PDF_IMPORT_DIR", str(BACKEND_DIR / "private_pdf_imports"))).expanduser()
PDF_IMPORT_DIR = (_pdf_dir if _pdf_dir.is_absolute() else BACKEND_DIR / _pdf_dir).resolve()
MAX_PDF_BYTES = max(1024 * 1024, int(os.getenv("MAX_PDF_BYTES", str(10 * 1024 * 1024))))
MAX_PDF_PAGES = max(1, int(os.getenv("MAX_PDF_PAGES", "80")))
PDF_OCR_ENABLED = os.getenv("PDF_OCR_ENABLED", "false").strip().lower() in {"1", "true", "yes", "on"}
PDF_EXTRACTION_TIMEOUT_SECONDS = max(5, min(600, int(os.getenv("PDF_EXTRACTION_TIMEOUT_SECONDS", "180"))))
PDF_WORKER_BATCH_SIZE = max(1, min(100, int(os.getenv("PDF_WORKER_BATCH_SIZE", "20"))))
PDF_WORKER_LEASE_SECONDS = max(PDF_EXTRACTION_TIMEOUT_SECONDS + 120, int(os.getenv("PDF_WORKER_LEASE_SECONDS", "900")))

# Application invitations use Brevo's API; Supabase account emails use its SMTP settings.
INVITATION_EMAIL_ENABLED = os.getenv("INVITATION_EMAIL_ENABLED", "false").strip().lower() in {"1", "true", "yes", "on"}
BREVO_API_KEY = os.getenv("BREVO_API_KEY", "").strip()
EMAIL_FROM_ADDRESS = os.getenv("EMAIL_FROM_ADDRESS", "noreply@notify.acadbud.in").strip()
EMAIL_FROM_NAME = " ".join(os.getenv("EMAIL_FROM_NAME", "AcadBud").split())
EMAIL_SITE_URL = os.getenv("EMAIL_SITE_URL", "https://acadbud.in").strip().rstrip("/")
if INVITATION_EMAIL_ENABLED:
    if not BREVO_API_KEY:
        raise RuntimeError("INVITATION_EMAIL_ENABLED requires BREVO_API_KEY.")
    from pydantic import EmailStr, TypeAdapter
    try:
        TypeAdapter(EmailStr).validate_python(EMAIL_FROM_ADDRESS)
    except ValueError:
        raise RuntimeError("EMAIL_FROM_ADDRESS must be a valid sender email address.") from None
    if not EMAIL_FROM_NAME or len(EMAIL_FROM_NAME) > 80:
        raise RuntimeError("EMAIL_FROM_NAME must contain 1 to 80 characters.")
    validate_provider_url(EMAIL_SITE_URL, "EMAIL_SITE_URL", origin_only=True)
