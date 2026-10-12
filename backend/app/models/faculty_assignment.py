from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class FacultyAssignment(Base):
    """Explicit faculty permission for one subject within one cohort."""

    __tablename__ = "faculty_assignments"
    __table_args__ = (UniqueConstraint("user_id", "cohort_id", "subject_id", name="uq_faculty_assignment_scope"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    cohort_id: Mapped[int] = mapped_column(ForeignKey("cohorts.id"))
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
