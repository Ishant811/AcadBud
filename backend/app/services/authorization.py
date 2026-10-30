from sqlalchemy.orm import Session

from app.models import CollegeAdminGrant, PlatformAdmin


def is_platform_admin(db: Session, user_id: int) -> bool:
    """Check the explicit platform-level grant; legacy User.role is not authority."""
    return db.get(PlatformAdmin, user_id) is not None



def has_college_admin_grant(db: Session, user_id: int, college_id: int) -> bool:
    """Check a grant for this exact college; grants never imply platform access."""
    return db.get(CollegeAdminGrant, (user_id, college_id)) is not None


def can_administer_college(db: Session, user_id: int, college_id: int) -> bool:
    """Platform admins can administer all colleges; college admins only their grants."""
    return is_platform_admin(db, user_id) or has_college_admin_grant(db, user_id, college_id)
