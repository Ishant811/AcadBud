"""Dependencies that resolve authenticated identity and enforce authorization."""
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core import config
from app.core.database import get_db
from app.core.security import decode_access_token, decode_access_token_claims
from app.services.auth_sessions import require_session
from app.core.supabase_auth import (
    SupabaseAuthError,
    decode_supabase_access_token,
    has_supabase_issuer,
)
from app.models import User
from app.services.auth_identity import find_supabase_identity
from app.services.authorization import is_platform_admin
from app.services.question_bank_access import can_manage_question_bank
from app.services.request_limits import enforce_authenticated_request_limit

bearer = HTTPBearer(auto_error=False)


def _user_from_supabase_token(token: str, db: Session) -> User | None:
    """Resolve a verified provider subject without trusting provider role claims."""
    try:
        claims = decode_supabase_access_token(token)
    except SupabaseAuthError as exc:
        # Return a safe generic error to avoid leaking provider/config internals.
        raise HTTPException(status_code=401, detail="Invalid or expired Supabase session") from exc

    identity = find_supabase_identity(db, claims["sub"])
    if identity is None:
        raise HTTPException(
            status_code=401,
            detail="Supabase identity is not linked to an AcadBud account. Complete account setup first.",
        )

    token_email = claims["email"].strip().lower()
    # Mappings are created only after Supabase reports a confirmed email. If the
    # provider's email changes later, require an explicit safe relink/update flow
    # rather than silently transferring an internal account to a new address.
    if token_email != identity.email_at_link.strip().lower():
        raise HTTPException(
            status_code=401,
            detail="The verified email on this identity changed. Account review is required.",
        )
    user = db.get(User, identity.user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="AcadBud account not found")
    require_session(db, user, provider="supabase", session_id=claims.get("session_id"))
    return user


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
    request: Request = None,
) -> User:
    """Resolve the requester through configured auth mode, then load app user."""
    if creds is None or creds.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Not authenticated")

    token = creds.credentials
    mode = config.AUTH_MODE

    # Legacy bearer tokens remain supported during legacy/hybrid rollout. Once
    # cut over to `supabase`, the local JWT secret is no longer an auth fallback.
    if mode in {"legacy", "hybrid"}:
        legacy_user_id = decode_access_token(token)
        if legacy_user_id is not None:
            user = db.get(User, legacy_user_id)
            if user is not None:
                claims = decode_access_token_claims(token)
                require_session(db, user, provider="legacy", session_id=claims.get("sid") if claims else None)
                enforce_authenticated_request_limit(db, request, user.id)
                return user
            raise HTTPException(status_code=401, detail="AcadBud account not found")

    if mode in {"hybrid", "supabase"}:
        # An unverified issuer is used only to decide whether to attempt JWKS
        # verification. The token is always signature/claim validated below.
        if has_supabase_issuer(token):
            user = _user_from_supabase_token(token, db)
            if user is not None:
                enforce_authenticated_request_limit(db, request, user.id)
                return user
        raise HTTPException(status_code=401, detail="Invalid or expired authentication token")

    raise HTTPException(status_code=401, detail="Invalid or expired token")


def require_admin(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> User:
    """Require an explicit platform-admin grant, separate from college roles."""
    if not is_platform_admin(db, user.id):
        raise HTTPException(status_code=403, detail="Platform admin access required")
    return user


def require_question_editor(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> User:
    """Allow platform admins and explicitly granted question-bank contributors."""
    if not can_manage_question_bank(db, user.id):
        raise HTTPException(status_code=403, detail="Question-bank contributor access required")
    return user


def get_optional_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
    request: Request = None,
) -> User | None:
    """Resolve an optional session for public catalogue routes.

    Missing credentials remain anonymous; supplied invalid credentials are not
    silently downgraded to anonymous access.
    """
    if creds is None:
        if request is not None and request.headers.get("authorization") is not None:
            raise HTTPException(status_code=401, detail="Invalid authentication header")
        return None
    return get_current_user(creds=creds, db=db, request=request)
