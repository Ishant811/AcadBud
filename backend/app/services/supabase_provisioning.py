"""Provision AcadBud application accounts for verified Supabase identities.

Supabase Auth owns credential verification. This service owns the separate,
transactional transition from a verified provider identity to an AcadBud user,
including invitation redemption and explicit role/membership assignment.
"""
from datetime import datetime, timezone
import hashlib

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import (
    AuditEvent,
    AuthIdentity,
    ClassMembership,
    Cohort,
    FacultyAssignment,
    OnboardingInvitation,
    User,
)
from app.services.access_policy import VALID_REGISTRATION_MODES
from app.services.auth_identity import UPGRADE_INVITATION_PREFIX, find_supabase_identity


class SupabaseProvisioningError(ValueError):
    """A verified provider identity could not be granted AcadBud access."""

    def __init__(self, message: str, *, status_code: int = 409):
        super().__init__(message)
        self.status_code = status_code


def _utc_datetime(value: datetime) -> datetime:
    """Treat naive database datetimes as UTC for old SQLite records."""
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def _validated_invitation(
    db: Session,
    *,
    raw_token: str,
    email: str,
    now: datetime,
) -> OnboardingInvitation:
    token = raw_token.strip()
    if len(token) < 32 or len(token) > 256:
        raise SupabaseProvisioningError(
            "The invitation is invalid, expired, revoked, already used, or assigned to another email.",
            status_code=403,
        )

    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    invitation = db.scalars(
        select(OnboardingInvitation).where(OnboardingInvitation.token_hash == token_hash)
    ).first()
    if invitation is None:
        raise SupabaseProvisioningError(
            "The invitation is invalid, expired, revoked, already used, or assigned to another email.",
            status_code=403,
        )

    expires_at = _utc_datetime(invitation.expires_at)
    if (
        invitation.used_at is not None
        or invitation.revoked_at is not None
        or expires_at <= now
        or invitation.email.strip().lower() != email
    ):
        raise SupabaseProvisioningError(
            "The invitation is invalid, expired, revoked, already used, or assigned to another email.",
            status_code=403,
        )

    cohort = db.get(Cohort, invitation.cohort_id)
    if cohort is None:
        raise SupabaseProvisioningError(
            "The invitation's class is no longer available. Request a new invitation.",
            status_code=409,
        )
    if invitation.role == "faculty":
        if invitation.subject_id is None:
            raise SupabaseProvisioningError(
                "This faculty invitation has no subject assignment. Ask an administrator for a corrected invitation.",
                status_code=409,
            )
        from app.models import Subject
        if db.get(Subject, invitation.subject_id) is None:
            raise SupabaseProvisioningError(
                "The faculty invitation's subject is no longer available. Ask an administrator for a new invitation.",
                status_code=409,
            )
    elif invitation.subject_id is not None:
        raise SupabaseProvisioningError(
            "This invitation has an inconsistent role assignment. Ask an administrator for a new invitation.",
            status_code=409,
        )
    return invitation


def provision_verified_supabase_identity(
    db: Session,
    *,
    subject: str,
    verified_email: str,
    registration_mode: str,
    invitation_token: str | None,
    full_name: str | None = None,
) -> User:
    """Create a new app user + provider mapping after verified-email bootstrap.

    The caller owns commit/rollback. Existing users must be handled through the
    explicit legacy-account linking service before this function is invoked.
    An invitation is claimed with a conditional UPDATE inside the same database
    transaction as user, identity, membership and audit-event creation.
    """
    email = verified_email.strip().lower()
    provider_subject = subject.strip()
    display_name = " ".join(full_name.split())[:120] if isinstance(full_name, str) else ""
    display_name = display_name or None
    if not email or not provider_subject:
        raise SupabaseProvisioningError("A verified email and provider identity are required.", status_code=400)
    if registration_mode not in VALID_REGISTRATION_MODES:
        raise SupabaseProvisioningError("AcadBud registration is temporarily unavailable.", status_code=503)

    existing_identity = find_supabase_identity(db, provider_subject)
    if existing_identity is not None:
        user = db.get(User, existing_identity.user_id)
        if user is None:
            raise SupabaseProvisioningError("The linked AcadBud profile is unavailable. Contact an administrator.")
        if user.email.strip().lower() != email or existing_identity.email_at_link.strip().lower() != email:
            raise SupabaseProvisioningError(
                "The verified email has changed since this identity was linked. Contact an administrator for review."
            )
        if display_name and not user.full_name:
            user.full_name = display_name
        return user

    existing_users = list(db.scalars(
        select(User).where(func.lower(User.email) == email).limit(2)
    ))
    if len(existing_users) > 1:
        raise SupabaseProvisioningError(
            "More than one AcadBud account matches this email. Contact an administrator before continuing."
        )
    if existing_users:
        raise SupabaseProvisioningError(
            "An AcadBud account already uses this email. Link the existing account using its previous AcadBud password."
        )

    if invitation_token and invitation_token.strip().startswith(UPGRADE_INVITATION_PREFIX):
        raise SupabaseProvisioningError(
            "This invitation upgrades an existing account; it cannot create a new AcadBud profile.", status_code=403,
        )

    now = datetime.now(timezone.utc)
    invitation = None
    cohort = None
    if invitation_token and invitation_token.strip():
        invitation = _validated_invitation(
            db, raw_token=invitation_token, email=email, now=now
        )
        cohort = db.get(Cohort, invitation.cohort_id)
        # Claim the invitation atomically. The outer transaction rolls this back
        # if any later user/profile/identity insert fails.
        claimed = db.execute(
            update(OnboardingInvitation)
            .where(
                OnboardingInvitation.id == invitation.id,
                OnboardingInvitation.used_at.is_(None),
                OnboardingInvitation.revoked_at.is_(None),
                OnboardingInvitation.expires_at > now,
                func.lower(OnboardingInvitation.email) == email,
            )
            .values(used_at=now)
            .execution_options(synchronize_session=False)
        )
        if claimed.rowcount != 1:
            raise SupabaseProvisioningError(
                "The invitation was just used or revoked. Request a new invitation.",
                status_code=409,
            )
    elif registration_mode != "open":
        raise SupabaseProvisioningError(
            "AcadBud registration is restricted. Use a valid invitation or request beta access.",
            status_code=403,
        )

    role = invitation.role if invitation else "student"
    user = User(
        email=email,
        full_name=display_name,
        password_hash=None,
        role=role,
        college_id=cohort.college_id if cohort else None,
    )
    db.add(user)
    db.flush()

    if invitation is not None and cohort is not None:
        if invitation.role in {"student", "cr"}:
            db.add(ClassMembership(
                user_id=user.id,
                cohort_id=cohort.id,
                role=invitation.role,
                is_active=True,
            ))
        elif invitation.role == "faculty":
            db.add(FacultyAssignment(
                user_id=user.id,
                cohort_id=cohort.id,
                subject_id=invitation.subject_id,
                is_active=True,
            ))

    db.add(AuthIdentity(
        user_id=user.id,
        provider="supabase",
        provider_subject=provider_subject,
        email_at_link=email,
        email_verified_at=now,
    ))
    db.add(AuditEvent(
        actor_user_id=user.id,
        college_id=cohort.college_id if cohort else None,
        action="auth_identity.provisioned",
        resource_type="auth_identity",
        resource_id=provider_subject,
        event_data={
            "provider": "supabase",
            "registration_mode": registration_mode,
            "invitation_id": invitation.id if invitation else None,
            "cohort_id": cohort.id if cohort else None,
            "role": role,
        },
    ))
    try:
        db.flush()
    except IntegrityError as exc:
        raise SupabaseProvisioningError(
            "This account or invitation was processed concurrently. Sign in again or request administrator assistance."
        ) from exc
    return user
