"""Supabase Auth token verification and verified-profile retrieval.

The API verifies asymmetric Supabase JWTs locally through the project's JWKS.
For older projects using the legacy HS256 signer, an explicitly configured
server-only JWT secret is supported during migration. The frontend must never
receive that secret.
"""
from functools import lru_cache
from typing import Any
from uuid import UUID

import httpx
import jwt
from jwt import PyJWKClientError

from app.core import config


class SupabaseAuthError(ValueError):
    """Raised when a Supabase access token cannot be verified safely."""


# Keep this deliberately narrow. Supabase's asymmetric JWT signing configuration
# supports the mainstream RSA/EC algorithms below; never trust the token's alg.
_ASYMMETRIC_ALGORITHMS = {"ES256", "ES384", "RS256", "RS384", "RS512"}


@lru_cache(maxsize=4)
def _jwks_client(jwks_url: str) -> jwt.PyJWKClient:
    """Cache public signing keys briefly to avoid a network call per request."""
    return jwt.PyJWKClient(jwks_url, cache_jwk_set=True, timeout=5, lifespan=600)


def _unverified_claims(token: str) -> dict[str, Any] | None:
    """Read only enough unsigned data to route a token; never authorize with it."""
    try:
        claims = jwt.decode(
            token,
            options={
                "verify_signature": False,
                "verify_exp": False,
                "verify_aud": False,
                "verify_iss": False,
            },
            algorithms=["HS256", "ES256", "ES384", "RS256", "RS384", "RS512"],
        )
    except (jwt.PyJWTError, TypeError, ValueError):
        return None
    return claims if isinstance(claims, dict) else None


def has_supabase_issuer(token: str) -> bool:
    """Determine whether verification should try Supabase, without trusting claims."""
    issuer = config.SUPABASE_AUTH_ISSUER
    if not issuer:
        return False
    claims = _unverified_claims(token)
    return bool(claims and claims.get("iss") == issuer)


def decode_supabase_access_token(token: str) -> dict[str, Any]:
    """Return claims only after signature, issuer, audience and time validation."""
    if not config.SUPABASE_URL or not config.SUPABASE_PUBLISHABLE_KEY or not config.SUPABASE_AUTH_ISSUER:
        raise SupabaseAuthError("Supabase Auth is not configured on this backend.")

    try:
        header = jwt.get_unverified_header(token)
        algorithm = header.get("alg")
        if not has_supabase_issuer(token):
            raise SupabaseAuthError("Token was not issued by the configured Supabase project.")

        if algorithm == "HS256":
            if not config.SUPABASE_JWT_SECRET:
                raise SupabaseAuthError(
                    "This Supabase project uses HS256; configure its server-only JWT secret, "
                    "or switch the project to asymmetric signing keys."
                )
            key: Any = config.SUPABASE_JWT_SECRET
        elif algorithm in _ASYMMETRIC_ALGORITHMS:
            if not config.SUPABASE_AUTH_JWKS_URL:
                raise SupabaseAuthError("Supabase Auth JWKS URL is not configured.")
            key = _jwks_client(config.SUPABASE_AUTH_JWKS_URL).get_signing_key_from_jwt(token).key
        else:
            raise SupabaseAuthError("Unsupported Supabase JWT signing algorithm.")

        claims = jwt.decode(
            token,
            key=key,
            algorithms=[algorithm],
            audience=config.SUPABASE_JWT_AUDIENCE,
            issuer=config.SUPABASE_AUTH_ISSUER,
            options={"require": ["exp", "iat", "sub", "iss", "aud"]},
        )
        if claims.get("role") != "authenticated":
            raise SupabaseAuthError("Token does not represent an authenticated Supabase user.")
        if claims.get("is_anonymous") is True:
            raise SupabaseAuthError("Anonymous Supabase sessions are not supported.")
        if not isinstance(claims.get("email"), str) or not claims["email"].strip():
            raise SupabaseAuthError("Supabase JWT has no valid email claim.")
        try:
            UUID(str(claims.get("sub", "")))
        except (ValueError, TypeError, AttributeError) as exc:
            raise SupabaseAuthError("Supabase JWT has no valid user subject.") from exc
        return claims
    except SupabaseAuthError:
        raise
    except (jwt.PyJWTError, PyJWKClientError, httpx.HTTPError, KeyError, TypeError, ValueError) as exc:
        raise SupabaseAuthError("Invalid or expired Supabase access token.") from exc
    except Exception as exc:
        # JWKS fetch failures can surface as urllib errors depending on the PyJWT
        # version. Fail closed and expose no upstream/network details to clients.
        raise SupabaseAuthError("Supabase access-token verification is unavailable.") from exc


def get_verified_supabase_user(access_token: str) -> dict[str, Any]:
    """Retrieve the Auth profile and require a verified email before linking.

    This endpoint call is intended for explicit identity bootstrap/linking rather
    than every protected API request. Normal requests use local JWT verification.
    """
    if not config.SUPABASE_URL or not config.SUPABASE_PUBLISHABLE_KEY:
        raise SupabaseAuthError("Supabase Auth is not configured on this backend.")
    claims = decode_supabase_access_token(access_token)
    try:
        response = httpx.get(
            f"{config.SUPABASE_URL}/auth/v1/user",
            headers={
                "apikey": config.SUPABASE_PUBLISHABLE_KEY,
                "Authorization": f"Bearer {access_token}",
                "Accept": "application/json",
            },
            timeout=5.0,
        )
        response.raise_for_status()
        profile = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise SupabaseAuthError("Could not verify the Supabase Auth user profile.") from exc

    if not isinstance(profile, dict) or str(profile.get("id", "")) != claims["sub"]:
        raise SupabaseAuthError("Supabase Auth returned a profile that does not match the token.")
    email = profile.get("email")
    # confirmed_at can mean a verified phone, not a verified email. Only the
    # email-specific provider field is authority for account linking/bootstrap.
    confirmed_at = profile.get("email_confirmed_at")
    if not isinstance(email, str) or not email.strip() or not isinstance(confirmed_at, str) or not confirmed_at.strip():
        raise SupabaseAuthError("Verify your email before linking an AcadBud account.")
    if email.strip().lower() != claims["email"].strip().lower():
        raise SupabaseAuthError("The session email changed. Sign in again before linking an account.")
    return profile


def clear_supabase_invitation_metadata(provider_subject: str) -> bool:
    """Best-effort remove the one-time invitation bearer from provider metadata.

    The Before User Created hook needs the raw token briefly so it can validate
    invite-only signups. After provisioning has succeeded, remove it from
    ``user_metadata``. The token is single-use and AcadBud stores only its hash.
    """
    if not config.SUPABASE_URL or not config.SUPABASE_SERVICE_ROLE_KEY:
        return False
    try:
        response = httpx.put(
            f"{config.SUPABASE_URL}/auth/v1/admin/users/{provider_subject}",
            headers={
                "apikey": config.SUPABASE_SERVICE_ROLE_KEY,
                "Authorization": f"Bearer {config.SUPABASE_SERVICE_ROLE_KEY}",
                "Content-Type": "application/json",
            },
            json={"user_metadata": {"acadbud_invitation_token": None}},
            timeout=5.0,
        )
        response.raise_for_status()
        return True
    except httpx.HTTPError:
        return False
