from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ClassMembership(Base):
    """A student's or CR's membership in one stable cohort."""

    __tablename__ = "class_memberships"
    __table_args__ = (
        UniqueConstraint("user_id", name="uq_class_membership_one_cohort_per_user"),
        CheckConstraint("role IN ('student', 'cr')", name="ck_class_membership_role"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    cohort_id: Mapped[int] = mapped_column(ForeignKey("cohorts.id"))
    role: Mapped[str] = mapped_column(String(12), default="student")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
