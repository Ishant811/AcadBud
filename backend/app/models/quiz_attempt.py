from datetime import datetime

from sqlalchemy import (
    Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer, JSON,
    String, Text, UniqueConstraint, false, func, text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class QuizAttempt(Base):
    """One server-owned quiz session. PracticeAttempt remains independent."""

    __tablename__ = "quiz_attempts"
    __table_args__ = (
        CheckConstraint("status IN ('in_progress', 'submitted', 'timed_out')", name="ck_quiz_attempt_status"),
        CheckConstraint("total_questions >= 1 AND total_questions <= 100", name="ck_quiz_attempt_question_count"),
        CheckConstraint("time_limit_seconds IS NULL OR (time_limit_seconds >= 60 AND time_limit_seconds <= 10800)", name="ck_quiz_attempt_time_limit"),
        Index("ix_quiz_attempts_user_started", "user_id", "started_at"),
        Index("ix_quiz_attempts_user_status", "user_id", "status"),
        Index("ix_quiz_attempts_assessment_user", "assessment_id", "user_id"),
        Index(
            "uq_quiz_attempts_one_active_per_user", "user_id", unique=True,
            sqlite_where=text("status = 'in_progress'"),
            postgresql_where=text("status = 'in_progress'"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    assessment_id: Mapped[int | None] = mapped_column(ForeignKey("classroom_assessments.id", ondelete="SET NULL"), nullable=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    subject_id: Mapped[int | None] = mapped_column(ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True)
    topic_id: Mapped[int | None] = mapped_column(ForeignKey("topics.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str] = mapped_column(String(140), nullable=False)
    mode: Mapped[str] = mapped_column(String(20), default="mixed", server_default="mixed", nullable=False)
    status: Mapped[str] = mapped_column(String(16), default="in_progress", server_default="in_progress", nullable=False)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    time_limit_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    deadline_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    elapsed_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    correct_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    incorrect_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    needs_review_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    unanswered_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    gradable_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    score_percent: Mapped[float | None] = mapped_column(nullable=True)

    questions: Mapped[list["QuizAttemptQuestion"]] = relationship(
        back_populates="attempt", cascade="all, delete-orphan", order_by="QuizAttemptQuestion.position"
    )


class QuizAttemptQuestion(Base):
    """Ordered immutable question snapshot plus this attempt's private answer state."""

    __tablename__ = "quiz_attempt_questions"
    __table_args__ = (
        UniqueConstraint("quiz_attempt_id", "position", name="uq_quiz_attempt_question_position"),
        CheckConstraint("position >= 0", name="ck_quiz_attempt_question_position"),
        CheckConstraint(
            "outcome IS NULL OR outcome IN ('correct', 'incorrect', 'needs_review', 'unverified', 'unanswered')",
            name="ck_quiz_attempt_question_outcome",
        ),
        Index("ix_quiz_attempt_questions_attempt", "quiz_attempt_id", "position"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    quiz_attempt_id: Mapped[int] = mapped_column(ForeignKey("quiz_attempts.id", ondelete="CASCADE"), nullable=False)
    # A snapshot remains reviewable if an editor later deletes the source record.
    question_id: Mapped[int | None] = mapped_column(ForeignKey("questions.id", ondelete="SET NULL"), nullable=True)
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    question_snapshot: Mapped[dict] = mapped_column(JSON, nullable=False)
    selected_option_keys: Mapped[list | None] = mapped_column(JSON, nullable=True)
    submitted_answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    marked_for_review: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false(), nullable=False)
    outcome: Mapped[str | None] = mapped_column(String(16), nullable=True)
    answer_was_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false(), nullable=False)

    attempt: Mapped[QuizAttempt] = relationship(back_populates="questions")
