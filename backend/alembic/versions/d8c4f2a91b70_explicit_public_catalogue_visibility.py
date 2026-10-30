"""Add explicit public visibility for syllabus versions and questions.

Revision ID: d8c4f2a91b70
Revises: c4e6f8a1d203
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "d8c4f2a91b70"
down_revision: Union[str, Sequence[str], None] = "c4e6f8a1d203"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "syllabus_versions",
        sa.Column("is_public", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.add_column(
        "questions",
        sa.Column("is_public", sa.Boolean(), server_default=sa.false(), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("questions", "is_public")
    op.drop_column("syllabus_versions", "is_public")
