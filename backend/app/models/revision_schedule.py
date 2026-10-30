from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class RevisionSchedule(Base):
    """User-scoped spaced-revision schedule for a source question.

    The schedule stores timing and self/auto-assessment signals, not answer keys.
    It can be updated from ordinary practice, completed quizzes, or a student's
    explicit self-rating after revisiting a question.
    """

    __tablename__ = "revision_schedules"
    __table_args__ = (
        UniqueConstraint("user_id", "question_id", name="uq_revision_schedule_user_question"),
        CheckConstraint("interval_days >= 0", name="ck_revision_schedule_interval_days"),
        CheckConstraint("repetitions >= 0", name="ck_revision_schedule_repetitions"),
        CheckConstraint("review_count >= 0", name="ck_revision_schedule_review_count"),
        CheckConstraint("ease_factor >= 1.3 AND ease_factor <= 3.0", name="ck_revision_schedule_ease_factor"),
        CheckConstraint(
            "last_outcome IN ('correct', 'incorrect', 'needs_review', 'unverified', 'unanswered', 'again', 'hard', 'good', 'easy')",
            name="ck_revision_schedule_outcome",
        ),
        Index("ix_revision_schedule_user_due", "user_id", "due_at"),
        Index("ix_revision_schedule_user_topic_due", "user_id", "topic_id", "due_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id", ondelete="CASCADE"), nullable=False)
    topic_id: Mapped[int | None] = mapped_column(ForeignKey("topics.id", ondelete="SET NULL"), nullable=True)
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=False)
    last_reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    interval_days: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    repetitions: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    ease_factor: Mapped[float] = mapped_column(Float, default=2.3, server_default="2.3", nullable=False)
    last_outcome: Mapped[str] = mapped_column(String(16), default="unverified", server_default="unverified", nullable=False)
    review_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
