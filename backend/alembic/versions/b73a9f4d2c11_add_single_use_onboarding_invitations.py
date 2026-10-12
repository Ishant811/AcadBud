"""Add single-use onboarding invitations."""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "b73a9f4d2c11"
down_revision: Union[str, None] = "9d4f2a7c1e60"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "onboarding_invitations",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("role", sa.String(length=12), nullable=False),
        sa.Column("cohort_id", sa.Integer(), nullable=False),
        sa.Column("subject_id", sa.Integer(), nullable=True),
        sa.Column("created_by_user_id", sa.Integer(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("role IN ('student', 'cr', 'faculty')", name="ck_onboarding_invitation_role"),
        sa.ForeignKeyConstraint(["cohort_id"], ["cohorts.id"]),
        sa.ForeignKeyConstraint(["subject_id"], ["subjects.id"]),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_onboarding_invitations_email", "onboarding_invitations", ["email"], unique=False)
    op.create_index("ix_onboarding_invitations_token_hash", "onboarding_invitations", ["token_hash"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_onboarding_invitations_token_hash", table_name="onboarding_invitations")
    op.drop_index("ix_onboarding_invitations_email", table_name="onboarding_invitations")
    op.drop_table("onboarding_invitations")
