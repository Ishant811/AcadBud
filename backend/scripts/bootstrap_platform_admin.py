"""One-time, operator-run bootstrap for the first platform administrator.

Run inside backend/ after the verified identity has an AcadBud profile:
    python -m scripts.bootstrap_platform_admin you@example.com --confirm

This never exposes an unauthenticated HTTP endpoint. It refuses to run after any
platform-admin grant exists. In Supabase mode, the user must have a mapped,
email-verified Supabase identity. Subsequent grants use the normal admin UI.
"""
import sys
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import config
from app.core.database import engine
from app.models import AuditEvent, AuthIdentity, PlatformAdmin, User


def bootstrap(email: str, confirmed: bool = False) -> int:
    normalized = email.strip().lower()
    if not confirmed:
        print("Refusing to proceed without --confirm.")
        return 2
    if not normalized or "@" not in normalized:
        print("Provide the exact email address of the verified user.")
        return 2
    with Session(engine) as session:
        if (session.scalar(select(func.count()).select_from(PlatformAdmin)) or 0) > 0:
            print("A platform admin already exists. Use the authenticated admin UI for further grants.")
            return 3
        user = session.scalars(select(User).where(func.lower(User.email) == normalized)).one_or_none()
        if user is None:
            print("No AcadBud user exists for that email. Complete verified account provisioning first.")
            return 4
        if config.AUTH_MODE in {"hybrid", "supabase"}:
            identity = session.scalars(select(AuthIdentity).where(
                AuthIdentity.provider == "supabase", AuthIdentity.user_id == user.id,
            )).one_or_none()
            if identity is None or identity.email_verified_at is None or identity.email_at_link.lower() != normalized:
                print("Supabase mode requires a matching identity with verified email before admin bootstrap.")
                return 5
        session.add(PlatformAdmin(user_id=user.id, granted_by_user_id=None))
        user.role = "admin"  # legacy display compatibility only, never an auth grant
        session.add(AuditEvent(
            actor_user_id=user.id,
            college_id=user.college_id,
            action="platform_admin.bootstrapped",
            resource_type="user",
            resource_id=str(user.id),
            event_data={"email": normalized, "method": "one_time_operator_script", "at": datetime.now(timezone.utc).isoformat()},
        ))
        session.commit()
        print(f"Bootstrapped the first platform admin for {normalized}.")
        return 0


if __name__ == "__main__":
    args = sys.argv[1:]
    if len(args) != 2 or args[1] != "--confirm":
        print("Usage: python -m scripts.bootstrap_platform_admin <verified-email> --confirm")
        sys.exit(2)
    sys.exit(bootstrap(args[0], confirmed=True))
