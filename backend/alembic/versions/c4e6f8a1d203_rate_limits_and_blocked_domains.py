"""Add maintained email-domain blocklist.

Revision ID: c4e6f8a1d203
Revises: b8d2f4a6c901
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "c4e6f8a1d203"
down_revision: Union[str, Sequence[str], None] = "b8d2f4a6c901"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "blocked_email_domains",
        sa.Column("domain", sa.String(length=255), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("domain"),
    )


def downgrade() -> None:
    op.drop_table("blocked_email_domains")
