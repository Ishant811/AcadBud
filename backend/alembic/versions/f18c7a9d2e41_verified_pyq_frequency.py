"""Add explicit PYQ frequency verification.

Revision ID: f18c7a9d2e41
Revises: e27a3c6d5b90
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "f18c7a9d2e41"
down_revision: Union[str, Sequence[str], None] = "e27a3c6d5b90"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("questions", sa.Column("frequency_verified", sa.Boolean(), server_default=sa.false(), nullable=False))


def downgrade() -> None:
    op.drop_column("questions", "frequency_verified")
