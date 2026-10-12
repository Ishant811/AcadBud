"""Add provider identity mapping and allow provider-managed accounts.

Revision ID: a7c1d9e4b620
Revises: f61b2c8d9a40
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "a7c1d9e4b620"
down_revision: Union[str, Sequence[str], None] = "f61b2c8d9a40"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "auth_identities",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("provider_subject", sa.String(length=255), nullable=False),
        sa.Column("email_at_link", sa.String(length=255), nullable=False),
        sa.Column("email_verified_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("provider", "provider_subject", name="uq_auth_identity_provider_subject"),
        sa.UniqueConstraint("provider", "user_id", name="uq_auth_identity_provider_user"),
    )
    op.create_index("ix_auth_identities_user_id", "auth_identities", ["user_id"])

    # Preserve every existing hash exactly. Accounts managed by a future provider
    # may not have a local password hash, so this column becomes nullable.
    with op.batch_alter_table("users") as batch_op:
        batch_op.alter_column(
            "password_hash",
            existing_type=sa.String(length=255),
            existing_nullable=False,
            nullable=True,
        )


def downgrade() -> None:
    bind = op.get_bind()
    null_password_count = bind.execute(
        sa.text("SELECT COUNT(*) FROM users WHERE password_hash IS NULL")
    ).scalar_one()
    if null_password_count:
        raise RuntimeError(
            "Cannot downgrade auth identity mapping while users have no local password hash. "
            "Reconcile those accounts before retrying the downgrade."
        )

    op.drop_index("ix_auth_identities_user_id", table_name="auth_identities")
    op.drop_table("auth_identities")
    with op.batch_alter_table("users") as batch_op:
        batch_op.alter_column(
            "password_hash",
            existing_type=sa.String(length=255),
            existing_nullable=True,
            nullable=False,
        )
