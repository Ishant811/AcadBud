from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, UniqueConstraint, func, true
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class StudentSubjectEnrollment(Base):
    """A student's active or historical choice of a subject for one semester offering."""

    __tablename__ = "student_subject_enrollments"
    __table_args__ = (
        UniqueConstraint(
            "user_id", "semester_offering_id", "version_subject_id",
            name="uq_student_subject_enrollment",
        ),
        Index("ix_student_subject_enrollments_user_offering_active", "user_id", "semester_offering_id", "is_active"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    semester_offering_id: Mapped[int] = mapped_column(ForeignKey("semester_offerings.id", ondelete="RESTRICT"), nullable=False)
    version_subject_id: Mapped[int] = mapped_column(ForeignKey("syllabus_version_subjects.id", ondelete="RESTRICT"), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true(), nullable=False)
    selected_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    selected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    deselected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
