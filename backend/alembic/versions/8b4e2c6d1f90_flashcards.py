"""add private topic flashcards and review history

Revision ID: 8b4e2c6d1f90
Revises: 7d31b6a2c904
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "8b4e2c6d1f90"
down_revision: Union[str, Sequence[str], None] = "7d31b6a2c904"
branch_labels = None
depends_on = None

def upgrade() -> None:
    op.create_table("flashcards",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("topic_id", sa.Integer(), sa.ForeignKey("topics.id", ondelete="CASCADE"), nullable=False),
        sa.Column("front", sa.String(2000), nullable=False), sa.Column("back", sa.String(8000), nullable=False),
        sa.Column("due_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("interval_days", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False))
    op.create_index("ix_flashcards_owner_topic", "flashcards", ["user_id", "topic_id"])
    op.create_table("flashcard_reviews",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("flashcard_id", sa.Integer(), sa.ForeignKey("flashcards.id", ondelete="CASCADE"), nullable=False),
        sa.Column("rating", sa.String(8), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("next_due_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_flashcard_reviews_owner_reviewed", "flashcard_reviews", ["user_id", "reviewed_at"])

def downgrade() -> None:
    op.drop_index("ix_flashcard_reviews_owner_reviewed", table_name="flashcard_reviews")
    op.drop_table("flashcard_reviews")
    op.drop_index("ix_flashcards_owner_topic", table_name="flashcards")
    op.drop_table("flashcards")
