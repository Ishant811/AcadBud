"""Explicit, auditable linking between Supabase identities and AcadBud users."""
from datetime import datetime, timezone
import hashlib

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import verify_password
from app.models import AuditEvent, AuthIdentity, OnboardingInvitation, User

UPGRADE_INVITATION_PREFIX = "upgrade_"


def consume_upgrade_invitation(db: Session, user: User, token: str | None) -> None:
    """Record a valid upgrade invitation after independent account-control proof.

    The existing-account link owns authorization. This invitation never assigns
    membership or roles and cannot prevent retries of an already verified link.
    """
    if not token or not token.startswith(UPGRADE_INVITATION_PREFIX):
        return
    now = datetime.now(timezone.utc)
    invitation = db.scalar(select(OnboardingInvitation).where(
        OnboardingInvitation.token_hash == hashlib.sha256(token.encode()).hexdigest(),
        func.lower(OnboardingInvitation.email) == user.email.strip().lower(),
    ))
    if invitation is None:
        return
    claimed = db.execute(update(OnboardingInvitation).where(
        OnboardingInvitation.id == invitation.id,
        OnboardingInvitation.used_at.is_(None), OnboardingInvitation.revoked_at.is_(None),
        OnboardingInvitation.expires_at > now,
    ).values(used_at=now).execution_options(synchronize_session=False))
    if claimed.rowcount == 1:
        db.add(AuditEvent(actor_user_id=user.id, college_id=user.college_id,
            action="onboarding_invitation.redeemed", resource_type="onboarding_invitation",
            resource_id=str(invitation.id), event_data={"purpose": "account_upgrade"}))


class IdentityLinkError(ValueError):
    """Raised when identity linking would be ambiguous or unsafe."""


def find_auth_identity(db: Session, provider: str, subject: str) -> AuthIdentity | None:
    return db.scalars(
        select(AuthIdentity).where(
            AuthIdentity.provider == provider,
            AuthIdentity.provider_subject == subject,
        )
    ).first()


def find_supabase_identity(db: Session, subject: str) -> AuthIdentity | None:
    """Compatibility/readability wrapper for the current Supabase provider."""
    return find_auth_identity(db, "supabase", subject)


def has_supabase_identity(db: Session, user_id: int) -> bool:
    """Linked accounts use provider passwords, including during hybrid rollout."""
    return db.scalar(select(AuthIdentity.id).where(
        AuthIdentity.provider == "supabase", AuthIdentity.user_id == user_id,
    )) is not None


def link_supabase_identity_to_existing_user(
    db: Session,
    *,
    subject: str,
    verified_email: str,
    legacy_password: str | None,
) -> User | None:
    """Link an Auth UUID to a legacy user after proof of prior account control.

    Existing custom accounts did not require verified email. Therefore a verified
    Supabase email alone does not claim a matching legacy row: the old password is
    required once. Accounts without a local password require administrator review.
    The caller owns the transaction and is responsible for commit/rollback.
    """
    normalized_email = verified_email.strip().lower()
    if not normalized_email or not subject.strip():
        raise IdentityLinkError("A verified email and provider subject are required.")

    existing_identity = find_supabase_identity(db, subject)
    if existing_identity is not None:
        user = db.get(User, existing_identity.user_id)
        if user is None:
            raise IdentityLinkError("The linked AcadBud account no longer exists; contact an administrator.")
        if user.deactivated_at is not None:
            raise IdentityLinkError("This account is unavailable. Contact support.")
        if user.email.strip().lower() != normalized_email:
            raise IdentityLinkError(
                "This identity's verified email changed. Account review is required before relinking."
            )
        return user

    # Serialize first linking with legacy login and password changes. A login
    # waiting on this row must observe the committed provider link before it
    # decides whether the old local password is still a supported credential.
    user = db.scalars(select(User).where(
        func.lower(User.email) == normalized_email,
    ).with_for_update().execution_options(populate_existing=True)).first()
    if user is None:
        return None
    if user.deactivated_at is not None:
        raise IdentityLinkError("This account is unavailable. Contact support.")

    other_identity = db.scalars(
        select(AuthIdentity).where(
            AuthIdentity.provider == "supabase",
            AuthIdentity.user_id == user.id,
        )
    ).first()
    if other_identity is not None:
        raise IdentityLinkError(
            "This AcadBud account is already linked to a different Supabase identity. Contact an administrator."
        )

    if not user.password_hash:
        raise IdentityLinkError(
            "This existing account needs administrator review before it can be linked safely."
        )
    if not legacy_password or not verify_password(legacy_password, user.password_hash):
        raise IdentityLinkError(
            "An AcadBud account already uses this email. Enter the password previously used for AcadBud to link your data."
        )

    identity = AuthIdentity(
        user_id=user.id,
        provider="supabase",
        provider_subject=subject,
        email_at_link=normalized_email,
        email_verified_at=datetime.now(timezone.utc),
    )
    db.add(identity)
    db.add(
        AuditEvent(
            actor_user_id=user.id,
            college_id=user.college_id,
            action="auth_identity.linked",
            resource_type="auth_identity",
            resource_id=subject,
            event_data={"provider": "supabase", "email": normalized_email},
        )
    )
    try:
        db.flush()
    except IntegrityError as exc:
        # Do not rollback here: transaction ownership belongs to the route/caller.
        # The caller translates the conflict and rolls back the complete unit.
        raise IdentityLinkError(
            "This identity or AcadBud account was linked concurrently. Refresh and try again."
        ) from exc
    return user
