"""Add public institution discovery and student cohort requests."""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e52a9bc71340"
down_revision: Union[str, tuple[str, str], None] = ("d91a7e6c4b20", "af531f620ca5")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "universities",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=180), nullable=False),
        sa.Column("slug", sa.String(length=100), nullable=False),
        sa.Column("country", sa.String(length=80), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("slug"),
    )
    op.add_column("colleges", sa.Column("university_id", sa.Integer(), nullable=True))
    with op.batch_alter_table("colleges") as batch_op:
        batch_op.create_foreign_key("fk_colleges_university_id_universities", "universities", ["university_id"], ["id"])
    op.create_table(
        "student_study_profiles",
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("university_id", sa.Integer(), nullable=True),
        sa.Column("college_id", sa.Integer(), nullable=True),
        sa.Column("cohort_id", sa.Integer(), nullable=True),
        sa.Column("semester", sa.Integer(), nullable=True),
        sa.Column("setup_complete", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["university_id"], ["universities.id"]),
        sa.ForeignKeyConstraint(["college_id"], ["colleges.id"]),
        sa.ForeignKeyConstraint(["cohort_id"], ["cohorts.id"]),
        sa.PrimaryKeyConstraint("user_id"),
    )
    op.create_table(
        "cohort_access_requests",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("cohort_id", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=16), server_default="pending", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reviewed_by_user_id", sa.Integer(), nullable=True),
        sa.Column("review_note", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["cohort_id"], ["cohorts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reviewed_by_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_cohort_access_requests_user_id", "cohort_access_requests", ["user_id"])
    op.create_index("ix_cohort_access_requests_cohort_id", "cohort_access_requests", ["cohort_id"])
    op.create_index("ix_cohort_access_requests_status", "cohort_access_requests", ["status"])
    op.create_index(
        "uq_one_pending_cohort_request_per_user",
        "cohort_access_requests",
        ["user_id"],
        unique=True,
        sqlite_where=sa.text("status = 'pending'"),
        postgresql_where=sa.text("status = 'pending'"),
    )


def downgrade() -> None:
    op.drop_index("uq_one_pending_cohort_request_per_user", table_name="cohort_access_requests")
    op.drop_index("ix_cohort_access_requests_status", table_name="cohort_access_requests")
    op.drop_index("ix_cohort_access_requests_cohort_id", table_name="cohort_access_requests")
    op.drop_index("ix_cohort_access_requests_user_id", table_name="cohort_access_requests")
    op.drop_table("cohort_access_requests")
    op.drop_table("student_study_profiles")
    with op.batch_alter_table("colleges") as batch_op:
        batch_op.drop_constraint("fk_colleges_university_id_universities", type_="foreignkey")
        batch_op.drop_column("university_id")
    op.drop_table("universities")
