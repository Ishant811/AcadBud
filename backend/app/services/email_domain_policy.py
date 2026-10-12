"""Optional exact-domain blocklist shared with the Supabase signup hook.

The list is maintained in the ``blocked_email_domains`` table. Empty means no
blocking. AcadBud intentionally does not block by TLD.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models import BlockedEmailDomain


def blocked_email_domains(db: Session) -> set[str]:
    values = db.scalars(select(BlockedEmailDomain.domain).where(BlockedEmailDomain.is_active.is_(True)))
    return {value.strip().lower().rstrip(".") for value in values if value and "@" not in value and "/" not in value}


def email_domain_is_blocked(email: str, blocked: set[str]) -> bool:
    value = str(email or "").strip().lower()
    if value.count("@") != 1:
        return True
    domain = value.rsplit("@", 1)[1].rstrip(".")
    if not domain or "." not in domain:
        return True
    return any(domain == item or domain.endswith("." + item) for item in blocked)


def ensure_email_domain_allowed(db: Session, email: str) -> None:
    from fastapi import HTTPException
    if email_domain_is_blocked(email, blocked_email_domains(db)):
        raise HTTPException(
            status_code=422,
            detail="This email domain cannot be used for AcadBud registration. Use another email address or contact the beta administrator.",
        )
