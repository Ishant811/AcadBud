"""Add Quiz Lab persistent sessions, question snapshots, and result history.

Revision ID: a9c4e1b7d260
Revises: b27c9a1f4e60
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "a9c4e1b7d260"
down_revision: Union[str, Sequence[str], None] = "b27c9a1f4e60"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "quiz_attempts",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("subject_id", sa.Integer(), nullable=True),
        sa.Column("topic_id", sa.Integer(), nullable=True),
        sa.Column("title", sa.String(length=140), nullable=False),
        sa.Column("mode", sa.String(length=20), server_default="mixed", nullable=False),
        sa.Column("status", sa.String(length=16), server_default="in_progress", nullable=False),
        sa.Column("total_questions", sa.Integer(), nullable=False),
        sa.Column("time_limit_seconds", sa.Integer(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("deadline_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("elapsed_seconds", sa.Integer(), nullable=True),
        sa.Column("correct_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("incorrect_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("needs_review_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("unanswered_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("gradable_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("score_percent", sa.Float(), nullable=True),
        sa.CheckConstraint("status IN ('in_progress', 'submitted', 'timed_out')", name="ck_quiz_attempt_status"),
        sa.CheckConstraint("total_questions >= 1 AND total_questions <= 100", name="ck_quiz_attempt_question_count"),
        sa.CheckConstraint("time_limit_seconds IS NULL OR (time_limit_seconds >= 60 AND time_limit_seconds <= 10800)", name="ck_quiz_attempt_time_limit"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["subject_id"], ["subjects.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["topic_id"], ["topics.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_quiz_attempts_user_started", "quiz_attempts", ["user_id", "started_at"])
    op.create_index("ix_quiz_attempts_user_status", "quiz_attempts", ["user_id", "status"])
    op.create_index(
        "uq_quiz_attempts_one_active_per_user", "quiz_attempts", ["user_id"], unique=True,
        sqlite_where=sa.text("status = 'in_progress'"),
        postgresql_where=sa.text("status = 'in_progress'"),
    )

    op.create_table(
        "quiz_attempt_questions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("quiz_attempt_id", sa.Integer(), nullable=False),
        sa.Column("question_id", sa.Integer(), nullable=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("question_snapshot", sa.JSON(), nullable=False),
        sa.Column("selected_option_keys", sa.JSON(), nullable=True),
        sa.Column("submitted_answer", sa.Text(), nullable=True),
        sa.Column("marked_for_review", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("outcome", sa.String(length=16), nullable=True),
        sa.Column("answer_was_verified", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.CheckConstraint("position >= 0", name="ck_quiz_attempt_question_position"),
        sa.CheckConstraint("outcome IS NULL OR outcome IN ('correct', 'incorrect', 'needs_review', 'unverified', 'unanswered')", name="ck_quiz_attempt_question_outcome"),
        sa.ForeignKeyConstraint(["quiz_attempt_id"], ["quiz_attempts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["question_id"], ["questions.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("quiz_attempt_id", "position", name="uq_quiz_attempt_question_position"),
    )
    op.create_index("ix_quiz_attempt_questions_attempt", "quiz_attempt_questions", ["quiz_attempt_id", "position"])


def downgrade() -> None:
    op.drop_index("ix_quiz_attempt_questions_attempt", table_name="quiz_attempt_questions")
    op.drop_table("quiz_attempt_questions")
    op.drop_index("uq_quiz_attempts_one_active_per_user", table_name="quiz_attempts")
    op.drop_index("ix_quiz_attempts_user_status", table_name="quiz_attempts")
    op.drop_index("ix_quiz_attempts_user_started", table_name="quiz_attempts")
    op.drop_table("quiz_attempts")
