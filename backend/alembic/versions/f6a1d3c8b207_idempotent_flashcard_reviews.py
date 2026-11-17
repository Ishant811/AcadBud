"""make flashcard review requests idempotent

Revision ID: f6a1d3c8b207
Revises: 8b4e2c6d1f90
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f6a1d3c8b207"
down_revision: Union[str, Sequence[str], None] = "8b4e2c6d1f90"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("flashcard_reviews", sa.Column("request_id", sa.String(length=36), nullable=True))
    op.create_index("uq_flashcard_reviews_request_id", "flashcard_reviews", ["request_id"], unique=True)


def downgrade() -> None:
    op.drop_index("uq_flashcard_reviews_request_id", table_name="flashcard_reviews")
    op.drop_column("flashcard_reviews", "request_id")
