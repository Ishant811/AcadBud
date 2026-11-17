"""Pure deployment checks. Errors name settings without echoing their values."""
import ipaddress
from urllib.parse import parse_qs, urlsplit


def validate_production_origins(origins: list[str]) -> None:
    if not origins:
        raise RuntimeError("Production CORS_ORIGINS requires exact HTTPS origins.")
    for origin in origins:
        try:
            parts = urlsplit(origin)
            port = parts.port
            host = parts.hostname or ""
            invalid = (
                parts.scheme != "https" or not host or parts.username is not None
                or parts.password is not None or parts.path or parts.query or parts.fragment
                or "*" in origin or any(character.isspace() for character in origin)
                or host.lower().rstrip(".") == "localhost" or host.lower().endswith(".localhost")
                or (port is not None and port < 1)
            )
            try:
                invalid = invalid or not ipaddress.ip_address(host).is_global
            except ValueError:
                pass  # DNS names are validated by the operator and TLS endpoint.
            if invalid:
                raise ValueError
        except ValueError:
            raise RuntimeError("Production CORS_ORIGINS must contain exact public HTTPS origins without paths, credentials or wildcards.") from None


def validate_database_tls(database_url: str) -> None:
    parts = urlsplit(database_url)
    modes = parse_qs(parts.query).get("sslmode", [])
    if parts.scheme != "postgresql+psycopg" or len(modes) != 1 or modes[0] not in {"require", "verify-ca", "verify-full"}:
        raise RuntimeError("Production DATABASE_URL requires PostgreSQL and sslmode=require, verify-ca or verify-full.")


def validate_provider_url(value: str, setting: str, *, origin_only: bool = False) -> None:
    """Provider credentials must only travel to explicit public HTTPS endpoints.

    This is configuration validation, not DNS pinning. Deployment still verifies
    the project/domain and prevents untrusted changes to the environment.
    """
    try:
        parts = urlsplit(value)
        host = (parts.hostname or "").lower().rstrip(".")
        invalid = (parts.scheme != "https" or not host or parts.username is not None
                   or parts.password is not None or parts.query or parts.fragment
                   or "\\" in value or "*" in value or any(c.isspace() for c in value)
                   or host == "localhost" or host.endswith(".localhost")
                   or (parts.port is not None and parts.port < 1)
                   or (origin_only and bool(parts.path)))
        try:
            invalid = invalid or not ipaddress.ip_address(host).is_global
        except ValueError:
            pass
        if invalid:
            raise ValueError
    except ValueError:
        raise RuntimeError(f"Production {setting} requires a public HTTPS endpoint without credentials, query parameters or fragments.") from None
