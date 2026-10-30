from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ClassroomAssessment(Base):
    """A faculty-authored assessment published to one cohort/subject scope."""

    __tablename__ = "classroom_assessments"
    __table_args__ = (
        CheckConstraint("status IN ('draft', 'published', 'closed', 'archived')", name="ck_classroom_assessment_status"),
        CheckConstraint("attempt_limit BETWEEN 1 AND 5", name="ck_classroom_assessment_attempt_limit"),
        CheckConstraint("duration_minutes IS NULL OR duration_minutes BETWEEN 1 AND 180", name="ck_classroom_assessment_duration"),
        CheckConstraint("json_array_length(question_ids) BETWEEN 1 AND 100", name="ck_classroom_assessment_question_count"),
        Index("ix_classroom_assessments_scope_status", "cohort_id", "subject_id", "status"),
        Index("ix_classroom_assessments_creator_created", "faculty_user_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    faculty_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    cohort_id: Mapped[int] = mapped_column(ForeignKey("cohorts.id", ondelete="CASCADE"), nullable=False)
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id", ondelete="RESTRICT"), nullable=False)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    question_ids: Mapped[list] = mapped_column(JSON, nullable=False)
    # Full immutable server-side snapshots (including protected answer keys); API
    # serializers never expose this field directly.
    question_snapshots: Mapped[list] = mapped_column(JSON, nullable=False)
    duration_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    attempt_limit: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)
    available_from: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(16), default="draft", server_default="draft", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
