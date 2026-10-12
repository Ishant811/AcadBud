"""External authentication identities linked to stable AcadBud user records."""
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class AuthIdentity(Base):
    """Map a provider subject to an immutable internal AcadBud user ID.

    Academic tables continue to reference ``users.id``. Provider identifiers
    remain isolated here so switching or adding an identity provider does not
    require rewriting the application's ownership relationships.
    """

    __tablename__ = "auth_identities"
    __table_args__ = (
        UniqueConstraint(
            "provider", "provider_subject", name="uq_auth_identity_provider_subject"
        ),
        UniqueConstraint("provider", "user_id", name="uq_auth_identity_provider_user"),
        Index("ix_auth_identities_user_id", "user_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    provider_subject: Mapped[str] = mapped_column(String(255), nullable=False)
    # Snapshot only; current provider profile information remains authoritative.
    email_at_link: Mapped[str] = mapped_column(String(255), nullable=False)
    email_verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
