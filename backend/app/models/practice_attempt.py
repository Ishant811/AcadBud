from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, JSON, String, Text, false, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class PracticeAttempt(Base):
    """A student's submitted answer for one accessible question.

    The record intentionally stores no answer key or solution text. Correctness is
    assigned by the backend only when the question has an explicitly verified
    choice answer; all other submissions remain comparison/review records.
    """

    __tablename__ = "practice_attempts"
    __table_args__ = (
        CheckConstraint(
            "outcome IN ('correct', 'incorrect', 'needs_review', 'unverified')",
            name="ck_practice_attempt_outcome",
        ),
        Index("ix_practice_attempt_user_created", "user_id", "created_at"),
        Index("ix_practice_attempt_user_question_created", "user_id", "question_id", "created_at"),
        Index("ix_practice_attempt_user_topic_created", "user_id", "topic_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id", ondelete="CASCADE"), nullable=False)
    topic_id: Mapped[int | None] = mapped_column(ForeignKey("topics.id", ondelete="SET NULL"), nullable=True)
    selected_option_keys: Mapped[list | None] = mapped_column(JSON, nullable=True)
    submitted_answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    outcome: Mapped[str] = mapped_column(String(16), nullable=False)
    answer_was_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false(), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
