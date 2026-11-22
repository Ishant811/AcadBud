from datetime import datetime, timezone
import hashlib

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import config
from app.core.database import get_db
from app.core.deps import bearer, get_current_user, is_platform_admin
from app.core.security import create_access_token, hash_password, verify_password
from app.services.auth_sessions import record_session, register_provider_session, provider_details
from app.core.supabase_auth import (
    SupabaseAuthError,
    decode_supabase_access_token,
    get_verified_supabase_user,
    clear_supabase_invitation_metadata,
)
from app.models import (
    AuditEvent,
    ClassMembership,
    Cohort,
    FacultyAssignment,
    OnboardingInvitation,
    User,
)
from app.schemas.auth import (
    LoginIn,
    RegisterIn,
    SupabaseIdentityBootstrapIn,
    TokenOut,
    UserOut,
)
from app.services.access_policy import current_registration_mode
from app.services.auth_identity import IdentityLinkError, UPGRADE_INVITATION_PREFIX, consume_upgrade_invitation, has_supabase_identity, link_supabase_identity_to_existing_user
from app.services.rate_limiter import RateLimitRule, enforce_rate_limits, client_ip
from app.services.turnstile import verify_turnstile
from app.services.email_domain_policy import ensure_email_domain_allowed
from app.services.supabase_provisioning import (
    SupabaseProvisioningError,
    provision_verified_supabase_identity,
)

router = APIRouter(prefix="/auth", tags=["Auth"])


def _require_legacy_auth() -> None:
    if config.AUTH_MODE == "supabase":
        raise HTTPException(
            status_code=410,
            detail="Email/password authentication is managed by Supabase Auth. Use the updated AcadBud authentication screen.",
        )


@router.post("/register", response_model=TokenOut, status_code=201)
def register(body: RegisterIn, db: Session = Depends(get_db), request: Request = None):
    _require_legacy_auth()
    email = str(body.email).strip().lower()
    if body.invitation_token and body.invitation_token.startswith(UPGRADE_INVITATION_PREFIX):
        raise HTTPException(status_code=403, detail="Use the verified email signup flow to upgrade an existing account")
    enforce_rate_limits(db, request, action="legacy_register", rules=(
        RateLimitRule(scope="ip", limit=8, window_seconds=3600),
        RateLimitRule(scope="email", limit=4, window_seconds=3600, identity=email),
    ))
    verify_turnstile(body.captcha_token, request, expected_action="legacy_register")
    ensure_email_domain_allowed(db, email)
    existing = db.scalars(select(User).where(User.email == email)).first()
    if existing:
        raise HTTPException(status_code=409, detail="Email already registered")
    invitation = None
    cohort = None
    registration_mode = current_registration_mode(db)
    if registration_mode in {"invite_only", "approval_required"} and not body.invitation_token:
        raise HTTPException(status_code=403, detail="AcadBud registration is restricted. Request access or use a valid invitation to create an account.")
    if body.invitation_token:
        token_hash = hashlib.sha256(body.invitation_token.encode()).hexdigest()
        invitation = db.scalars(select(OnboardingInvitation).where(OnboardingInvitation.token_hash == token_hash)).first()
        now = datetime.now(timezone.utc)
        if invitation is None or invitation.used_at is not None or invitation.revoked_at is not None:
            raise HTTPException(status_code=400, detail="Invitation is invalid, expired, revoked or already used")
        expires_at = invitation.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at <= now or invitation.email.lower() != email:
            raise HTTPException(status_code=400, detail="Invitation is invalid, expired, revoked or already used")
        cohort = db.get(Cohort, invitation.cohort_id)
        if cohort is None:
            raise HTTPException(status_code=400, detail="Invitation cohort is no longer available")

    try:
        # Claim the invite with a conditional UPDATE so concurrent requests cannot
        # redeem the same bearer token twice. The surrounding transaction rolls back
        # the claim if user creation or assignment fails.
        if invitation is not None:
            claimed = db.execute(update(OnboardingInvitation).where(
                OnboardingInvitation.id == invitation.id,
                OnboardingInvitation.used_at.is_(None),
                OnboardingInvitation.revoked_at.is_(None),
                OnboardingInvitation.expires_at > now,
                OnboardingInvitation.email == email,
            ).values(used_at=now).execution_options(synchronize_session=False))
            if claimed.rowcount != 1:
                db.rollback()
                raise HTTPException(status_code=400, detail="Invitation is invalid, expired, revoked or already used")
            db.refresh(invitation)
        full_name = " ".join(body.full_name.split())[:120] if body.full_name else None
        user = User(email=email, full_name=full_name or None, password_hash=hash_password(body.password), role=(invitation.role if invitation else "student"), college_id=(cohort.college_id if cohort else None))
        db.add(user)
        db.flush()
        if invitation is not None and cohort is not None:
            if invitation.role in {"student", "cr"}:
                db.add(ClassMembership(user_id=user.id, cohort_id=cohort.id, role=invitation.role, is_active=True))
            elif invitation.role == "faculty":
                if invitation.subject_id is None:
                    raise HTTPException(status_code=400, detail="Faculty invitation is missing its subject assignment")
                db.add(FacultyAssignment(user_id=user.id, cohort_id=cohort.id, subject_id=invitation.subject_id, is_active=True))
            db.add(AuditEvent(actor_user_id=user.id, college_id=cohort.college_id, action="onboarding_invitation.redeemed", resource_type="onboarding_invitation", resource_id=str(invitation.id), event_data={"role": invitation.role, "cohort_id": cohort.id}))
        session = record_session(db, user, provider="legacy", request=request)
        db.commit()
        db.refresh(user)
    except Exception:
        db.rollback()
        raise
    return TokenOut(access_token=create_access_token(user.id, session_id=session.id))


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db), request: Request = None):
    _require_legacy_auth()
    email = str(body.email).strip().lower()
    enforce_rate_limits(db, request, action="legacy_login", rules=(
        RateLimitRule(scope="ip", limit=18, window_seconds=900),
        RateLimitRule(scope="email_ip", limit=10, window_seconds=900, identity=f"{email}|{client_ip(request)}"),
    ))
    user = db.scalars(select(User).where(User.email == email).with_for_update().execution_options(populate_existing=True)).first()
    if (user is None or user.deactivated_at is not None or not user.password_hash
            or has_supabase_identity(db, user.id)
            or not verify_password(body.password, user.password_hash)):
        db.add(AuditEvent(action="auth.login_failed", resource_type="authentication",
            event_data={"method": "legacy", "result": "Invalid email or password"}))
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid email or password")
    db.add(AuditEvent(actor_user_id=user.id, college_id=user.college_id,
        action="auth.login_succeeded", resource_type="user", resource_id=str(user.id),
        event_data={"method": "legacy"}))
    session = record_session(db, user, provider="legacy", request=request)
    db.commit()
    return TokenOut(access_token=create_access_token(user.id, session_id=session.id))


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "college_id": user.college_id,
        "is_platform_admin": is_platform_admin(db, user.id),
    }


@router.post("/supabase/bootstrap", response_model=UserOut)
def bootstrap_supabase_identity(
    body: SupabaseIdentityBootstrapIn,
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
    request: Request = None,
):
    """Link an old account or provision a newly verified provider identity.

    Verified email ownership does not silently claim an old AcadBud row: legacy
    accounts still require their previous password. New users receive profiles
    only under the current registration policy, with invitation-backed role and
    membership creation performed in one database transaction.
    """
    if config.AUTH_MODE not in {"hybrid", "supabase"}:
        raise HTTPException(status_code=409, detail="Supabase identity bootstrap is available only when AUTH_MODE=hybrid or supabase.")
    if creds is None or creds.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Not authenticated")
    enforce_rate_limits(db, request, action="supabase_bootstrap", rules=(
        RateLimitRule(scope="ip", limit=30, window_seconds=3600),
    ))
    try:
        claims = decode_supabase_access_token(creds.credentials)
        profile = get_verified_supabase_user(creds.credentials)
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc

    provider_details(claims)
    subject = str(profile.get("id", ""))
    email = str(profile.get("email", "")).strip().lower()
    metadata = profile.get("user_metadata")
    raw_full_name = metadata.get("full_name") if isinstance(metadata, dict) else None
    full_name = " ".join(raw_full_name.split())[:120] if isinstance(raw_full_name, str) else None
    full_name = full_name or None
    # Email confirmation links commonly open in a new browser tab, where the
    # original tab's sessionStorage invitation token is unavailable. Recover the
    # token captured at signup from provider metadata as a fallback; the normal
    # provisioning service still validates its hash, expiry, email, role and
    # single-use claim transactionally before granting any access.
    metadata_invitation = metadata.get("acadbud_invitation_token") if isinstance(metadata, dict) else None
    if not isinstance(metadata_invitation, str) or not metadata_invitation.strip() or len(metadata_invitation) > 256:
        metadata_invitation = None
    invitation_token = body.invitation_token or metadata_invitation
    token_email = str(claims.get("email", "")).strip().lower()
    if not subject or subject != claims.get("sub") or not email or token_email != email:
        raise HTTPException(status_code=401, detail="Invalid Supabase identity profile")
    enforce_rate_limits(db, request, action="supabase_bootstrap_subject", rules=(
        RateLimitRule(scope="subject", limit=8, window_seconds=3600, identity=subject),
    ))
    ensure_email_domain_allowed(db, email)

    try:
        user = link_supabase_identity_to_existing_user(
            db,
            subject=subject,
            verified_email=email,
            legacy_password=(body.legacy_password.get_secret_value() if body.legacy_password else None),
        )
        if user is None:
            user = provision_verified_supabase_identity(
                db,
                subject=subject,
                verified_email=email,
                registration_mode=current_registration_mode(db),
                invitation_token=invitation_token,
                full_name=full_name,
            )
        else:
            consume_upgrade_invitation(db, user, invitation_token)
        register_provider_session(db, user, claims, request)
        # Backfill a display name from the provider only when an existing linked
        # account has none. Never overwrite a profile name the user already has.
        if full_name and not user.full_name:
            user.full_name = full_name
        db.commit()
        db.refresh(user)
        # The hook needed the invitation token transiently; a successful bootstrap
        # has now consumed it (or linked an existing account), so clear provider metadata.
        clear_supabase_invitation_metadata(subject)
    except IdentityLinkError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except SupabaseProvisioningError as exc:
        db.rollback()
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="This account or invitation was processed concurrently. Sign in again or request administrator assistance.") from exc
    except Exception:
        db.rollback()
        raise

    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "college_id": user.college_id,
        "is_platform_admin": is_platform_admin(db, user.id),
    }
