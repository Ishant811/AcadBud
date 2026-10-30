"""Add explicit college-scoped admin grants.

Revision ID: ab71c4e82d10
Revises: d8c4f2a91b70
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "ab71c4e82d10"
down_revision: Union[str, Sequence[str], None] = "d8c4f2a91b70"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "college_admin_grants",
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("college_id", sa.Integer(), nullable=False),
        sa.Column("granted_by_user_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["college_id"], ["colleges.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["granted_by_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("user_id", "college_id", name="pk_college_admin_grants"),
    )
    op.create_index("ix_college_admin_grants_college_id", "college_admin_grants", ["college_id"])


def downgrade() -> None:
    op.drop_index("ix_college_admin_grants_college_id", table_name="college_admin_grants")
    op.drop_table("college_admin_grants")
