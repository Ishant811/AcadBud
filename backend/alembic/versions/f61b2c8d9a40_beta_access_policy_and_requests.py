"""Add runtime registration policy and public beta access requests.

Revision ID: f61b2c8d9a40
Revises: e52a9bc71340
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "f61b2c8d9a40"
down_revision: Union[str, Sequence[str], None] = "e52a9bc71340"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "app_settings",
        sa.Column("key", sa.String(length=100), nullable=False),
        sa.Column("value", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.PrimaryKeyConstraint("key"),
    )
    op.execute(sa.text(
        "INSERT INTO app_settings (key, value, description) VALUES "
        "('registration_mode', 'invite_only', 'Registration mode: invite_only or open. Access requests remain available in either mode.')"
    ))
    op.create_table(
        "beta_access_requests",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("cohort_id", sa.Integer(), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=16), server_default="pending", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reviewed_by_user_id", sa.Integer(), nullable=True),
        sa.Column("review_note", sa.Text(), nullable=True),
        sa.Column("invitation_id", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(["cohort_id"], ["cohorts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reviewed_by_user_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["invitation_id"], ["onboarding_invitations.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_beta_access_requests_email", "beta_access_requests", ["email"])
    op.create_index("ix_beta_access_requests_cohort_id", "beta_access_requests", ["cohort_id"])
    op.create_index("ix_beta_access_requests_status", "beta_access_requests", ["status"])
    op.create_index(
        "uq_one_pending_beta_request_per_email", "beta_access_requests", ["email"], unique=True,
        sqlite_where=sa.text("status = 'pending'"),
        postgresql_where=sa.text("status = 'pending'"),
    )


def downgrade() -> None:
    op.drop_index("uq_one_pending_beta_request_per_email", table_name="beta_access_requests")
    op.drop_index("ix_beta_access_requests_status", table_name="beta_access_requests")
    op.drop_index("ix_beta_access_requests_cohort_id", table_name="beta_access_requests")
    op.drop_index("ix_beta_access_requests_email", table_name="beta_access_requests")
    op.drop_table("beta_access_requests")
    op.drop_table("app_settings")
