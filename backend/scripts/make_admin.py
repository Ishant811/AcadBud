"""Gives a registered user an explicit platform-admin grant.

    python -m scripts.make_admin you@example.com

Register first (POST /auth/register), then run this. Admins can create shared
deadlines and add or delete subjects and programs. Log in again afterwards.
"""
import sys

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import engine
from app.models import PlatformAdmin, User


def make_admin(email: str) -> int:
    with Session(engine) as session:
        user = session.scalars(select(User).where(User.email == email.strip().lower())).first()
        if user is None:
            print(f"No user with email {email}. Register first through /auth/register.")
            return 1
        user.role = "admin"  # legacy display compatibility; not used for authorization
        if session.get(PlatformAdmin, user.id) is None:
            session.add(PlatformAdmin(user_id=user.id))
        session.commit()
        print(f"{user.email} now has an explicit platform-admin grant.")
        return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python -m scripts.make_admin you@example.com")
        sys.exit(1)
    sys.exit(make_admin(sys.argv[1]))
