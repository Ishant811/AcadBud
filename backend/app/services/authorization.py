from sqlalchemy.orm import Session

from app.models import PlatformAdmin


def is_platform_admin(db: Session, user_id: int) -> bool:
    """Check the explicit platform-level grant; legacy User.role is not authority."""
    return db.get(PlatformAdmin, user_id) is not None
