"""Add database-backed fixed-window rate-limit counters.

Revision ID: b8d2f4a6c901
Revises: a7c1d9e4b620
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "b8d2f4a6c901"
down_revision: Union[str, Sequence[str], None] = "a7c1d9e4b620"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "rate_limit_buckets",
        sa.Column("bucket_key", sa.String(length=64), nullable=False),
        sa.Column("window_start", sa.Integer(), nullable=False),
        sa.Column("attempt_count", sa.Integer(), nullable=False, server_default="0"),
        sa.PrimaryKeyConstraint("bucket_key", "window_start", name="pk_rate_limit_buckets"),
    )
    op.create_index("ix_rate_limit_buckets_window_start", "rate_limit_buckets", ["window_start"])


def downgrade() -> None:
    op.drop_index("ix_rate_limit_buckets_window_start", table_name="rate_limit_buckets")
    op.drop_table("rate_limit_buckets")
