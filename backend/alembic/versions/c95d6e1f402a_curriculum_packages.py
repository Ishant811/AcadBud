"""Retain curriculum package sources, identities and review evidence.

Revision ID: c95d6e1f402a
Revises: b84f5d0c213e
"""
from alembic import op
import sqlalchemy as sa

revision = "c95d6e1f402a"
down_revision = "b84f5d0c213e"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "curriculum_packages",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("syllabus_version_id", sa.Integer(), sa.ForeignKey("syllabus_versions.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("imported_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("filename", sa.String(180), nullable=False),
        sa.Column("sha256", sa.String(64), nullable=False),
        sa.Column("archive", sa.LargeBinary(), nullable=False),
        sa.Column("tables", sa.JSON(), nullable=False),
        sa.Column("mappings", sa.JSON(), nullable=False),
        sa.Column("report", sa.JSON(), nullable=False),
        sa.Column("reviewed_by_user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("reviewed_at", sa.DateTime(timezone=True)),
        sa.Column("review_notes", sa.String(2000)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_curriculum_packages_sha256", "curriculum_packages", ["sha256"])


def downgrade():
    op.drop_index("ix_curriculum_packages_sha256", table_name="curriculum_packages")
    op.drop_table("curriculum_packages")
