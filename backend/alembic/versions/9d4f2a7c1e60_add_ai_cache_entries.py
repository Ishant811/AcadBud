"""Add bounded AI response cache."""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "9d4f2a7c1e60"
down_revision: Union[str, None] = "af531f620ca5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    op.create_table(
        "ai_cache_entries",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("cache_key", sa.String(length=64), nullable=False),
        sa.Column("model", sa.String(length=80), nullable=False),
        sa.Column("response_text", sa.Text(), nullable=False),
        sa.Column("response_json", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_ai_cache_entries_cache_key", "ai_cache_entries", ["cache_key"], unique=True)
    op.create_index("ix_ai_cache_entries_expires_at", "ai_cache_entries", ["expires_at"], unique=False)

def downgrade() -> None:
    op.drop_index("ix_ai_cache_entries_expires_at", table_name="ai_cache_entries")
    op.drop_index("ix_ai_cache_entries_cache_key", table_name="ai_cache_entries")
    op.drop_table("ai_cache_entries")
