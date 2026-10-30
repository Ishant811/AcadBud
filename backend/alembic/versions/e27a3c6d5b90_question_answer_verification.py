"""Add explicit answer and solution verification flags.

Revision ID: e27a3c6d5b90
Revises: ab71c4e82d10
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "e27a3c6d5b90"
down_revision: Union[str, Sequence[str], None] = "ab71c4e82d10"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("questions", sa.Column("answer_verified", sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column("questions", sa.Column("solution_verified", sa.Boolean(), server_default=sa.false(), nullable=False))


def downgrade() -> None:
    op.drop_column("questions", "solution_verified")
    op.drop_column("questions", "answer_verified")
