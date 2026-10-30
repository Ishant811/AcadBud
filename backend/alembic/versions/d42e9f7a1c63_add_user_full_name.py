"""Add nullable display name to users.

Revision ID: d42e9f7a1c63
Revises: c71a6d8e2f90
Create Date: 2026-10-21
"""
from alembic import op
import sqlalchemy as sa

revision = "d42e9f7a1c63"
down_revision = "c71a6d8e2f90"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("full_name", sa.String(length=120), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "full_name")
