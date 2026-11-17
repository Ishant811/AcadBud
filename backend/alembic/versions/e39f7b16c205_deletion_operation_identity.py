"""Persist single-use deletion operation identity without historical backfill."""
from alembic import op
import sqlalchemy as sa

revision = "e39f7b16c205"
down_revision = "d16b8a92f043"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("account_deletion_cases",
        sa.Column("case_id", sa.String(36), primary_key=True),
        sa.Column("operation_id", sa.String(36), nullable=False, unique=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True, unique=True),
        sa.Column("state", sa.String(16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("state IN ('suspended', 'purging', 'completed')", name="ck_deletion_case_state"))


def downgrade():
    op.drop_table("account_deletion_cases")
