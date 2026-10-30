"""Persist user-scoped question practice attempts.

Revision ID: b27c9a1f4e60
Revises: d42e9f7a1c63
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "b27c9a1f4e60"
down_revision: Union[str, Sequence[str], None] = "d42e9f7a1c63"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "practice_attempts",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("question_id", sa.Integer(), nullable=False),
        sa.Column("topic_id", sa.Integer(), nullable=True),
        sa.Column("selected_option_keys", sa.JSON(), nullable=True),
        sa.Column("submitted_answer", sa.Text(), nullable=True),
        sa.Column("outcome", sa.String(length=16), nullable=False),
        sa.Column("answer_was_verified", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "outcome IN ('correct', 'incorrect', 'needs_review', 'unverified')",
            name="ck_practice_attempt_outcome",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["question_id"], ["questions.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["topic_id"], ["topics.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_practice_attempt_user_created", "practice_attempts", ["user_id", "created_at"])
    op.create_index("ix_practice_attempt_user_question_created", "practice_attempts", ["user_id", "question_id", "created_at"])
    op.create_index("ix_practice_attempt_user_topic_created", "practice_attempts", ["user_id", "topic_id", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_practice_attempt_user_topic_created", table_name="practice_attempts")
    op.drop_index("ix_practice_attempt_user_question_created", table_name="practice_attempts")
    op.drop_index("ix_practice_attempt_user_created", table_name="practice_attempts")
    op.drop_table("practice_attempts")
