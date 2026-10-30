"""Add spaced revision schedules and cohort classroom assessments.

Revision ID: c48f7d2e913a
Revises: a9c4e1b7d260
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "c48f7d2e913a"
down_revision: Union[str, Sequence[str], None] = "a9c4e1b7d260"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "revision_schedules",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("question_id", sa.Integer(), nullable=False),
        sa.Column("topic_id", sa.Integer(), nullable=True),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("interval_days", sa.Integer(), server_default="0", nullable=False),
        sa.Column("repetitions", sa.Integer(), server_default="0", nullable=False),
        sa.Column("ease_factor", sa.Float(), server_default="2.3", nullable=False),
        sa.Column("last_outcome", sa.String(length=16), server_default="unverified", nullable=False),
        sa.Column("review_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("interval_days >= 0", name="ck_revision_schedule_interval_days"),
        sa.CheckConstraint("repetitions >= 0", name="ck_revision_schedule_repetitions"),
        sa.CheckConstraint("review_count >= 0", name="ck_revision_schedule_review_count"),
        sa.CheckConstraint("ease_factor >= 1.3 AND ease_factor <= 3.0", name="ck_revision_schedule_ease_factor"),
        sa.CheckConstraint("last_outcome IN ('correct', 'incorrect', 'needs_review', 'unverified', 'unanswered', 'again', 'hard', 'good', 'easy')", name="ck_revision_schedule_outcome"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["question_id"], ["questions.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["topic_id"], ["topics.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "question_id", name="uq_revision_schedule_user_question"),
    )
    op.create_index("ix_revision_schedule_user_due", "revision_schedules", ["user_id", "due_at"])
    op.create_index("ix_revision_schedule_user_topic_due", "revision_schedules", ["user_id", "topic_id", "due_at"])

    op.create_table(
        "classroom_assessments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("faculty_user_id", sa.Integer(), nullable=False),
        sa.Column("cohort_id", sa.Integer(), nullable=False),
        sa.Column("subject_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=180), nullable=False),
        sa.Column("instructions", sa.Text(), nullable=True),
        sa.Column("question_ids", sa.JSON(), nullable=False),
        sa.Column("question_snapshots", sa.JSON(), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=True),
        sa.Column("attempt_limit", sa.Integer(), server_default="1", nullable=False),
        sa.Column("available_from", sa.DateTime(timezone=True), nullable=True),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.String(length=16), server_default="draft", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("status IN ('draft', 'published', 'closed', 'archived')", name="ck_classroom_assessment_status"),
        sa.CheckConstraint("attempt_limit BETWEEN 1 AND 5", name="ck_classroom_assessment_attempt_limit"),
        sa.CheckConstraint("duration_minutes IS NULL OR duration_minutes BETWEEN 1 AND 180", name="ck_classroom_assessment_duration"),
        sa.CheckConstraint("json_array_length(question_ids) BETWEEN 1 AND 100", name="ck_classroom_assessment_question_count"),
        sa.ForeignKeyConstraint(["faculty_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["cohort_id"], ["cohorts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["subject_id"], ["subjects.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_classroom_assessments_scope_status", "classroom_assessments", ["cohort_id", "subject_id", "status"])
    op.create_index("ix_classroom_assessments_creator_created", "classroom_assessments", ["faculty_user_id", "created_at"])

    # SQLite requires a table recreation to add a foreign key. Recreate the
    # existing quiz indexes explicitly so the partial one-active-attempt guard
    # remains intact on both SQLite and PostgreSQL.
    op.drop_index("uq_quiz_attempts_one_active_per_user", table_name="quiz_attempts")
    op.drop_index("ix_quiz_attempts_user_status", table_name="quiz_attempts")
    op.drop_index("ix_quiz_attempts_user_started", table_name="quiz_attempts")
    with op.batch_alter_table("quiz_attempts", recreate="always") as batch_op:
        batch_op.add_column(sa.Column("assessment_id", sa.Integer(), nullable=True))
        batch_op.create_foreign_key(
            "fk_quiz_attempts_assessment_id_classroom_assessments",
            "classroom_assessments", ["assessment_id"], ["id"], ondelete="SET NULL",
        )
    op.create_index("ix_quiz_attempts_user_started", "quiz_attempts", ["user_id", "started_at"])
    op.create_index("ix_quiz_attempts_user_status", "quiz_attempts", ["user_id", "status"])
    op.create_index("ix_quiz_attempts_assessment_user", "quiz_attempts", ["assessment_id", "user_id"])
    op.create_index(
        "uq_quiz_attempts_one_active_per_user", "quiz_attempts", ["user_id"], unique=True,
        sqlite_where=sa.text("status = 'in_progress'"),
        postgresql_where=sa.text("status = 'in_progress'"),
    )


def downgrade() -> None:
    op.drop_index("uq_quiz_attempts_one_active_per_user", table_name="quiz_attempts")
    op.drop_index("ix_quiz_attempts_assessment_user", table_name="quiz_attempts")
    op.drop_index("ix_quiz_attempts_user_status", table_name="quiz_attempts")
    op.drop_index("ix_quiz_attempts_user_started", table_name="quiz_attempts")
    with op.batch_alter_table("quiz_attempts", recreate="always") as batch_op:
        batch_op.drop_constraint("fk_quiz_attempts_assessment_id_classroom_assessments", type_="foreignkey")
        batch_op.drop_column("assessment_id")
    op.create_index("ix_quiz_attempts_user_started", "quiz_attempts", ["user_id", "started_at"])
    op.create_index("ix_quiz_attempts_user_status", "quiz_attempts", ["user_id", "status"])
    op.create_index(
        "uq_quiz_attempts_one_active_per_user", "quiz_attempts", ["user_id"], unique=True,
        sqlite_where=sa.text("status = 'in_progress'"),
        postgresql_where=sa.text("status = 'in_progress'"),
    )
    op.drop_index("ix_classroom_assessments_creator_created", table_name="classroom_assessments")
    op.drop_index("ix_classroom_assessments_scope_status", table_name="classroom_assessments")
    op.drop_table("classroom_assessments")
    op.drop_index("ix_revision_schedule_user_topic_due", table_name="revision_schedules")
    op.drop_index("ix_revision_schedule_user_due", table_name="revision_schedules")
    op.drop_table("revision_schedules")
