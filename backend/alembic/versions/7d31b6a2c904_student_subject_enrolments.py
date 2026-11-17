"""add semester-aware syllabus subjects and student subject enrolments

Revision ID: 7d31b6a2c904
Revises: c48f7d2e913a
Create Date: 2026-11-01
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "7d31b6a2c904"
down_revision: Union[str, Sequence[str], None] = "c48f7d2e913a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Alembic's batch context uses native ALTER TABLE on PostgreSQL and a safe
    # table rebuild on SQLite test databases.
    with op.batch_alter_table("syllabus_version_subjects") as batch_op:
        batch_op.add_column(sa.Column("semester", sa.Integer(), server_default="1", nullable=False))
        batch_op.add_column(sa.Column("credits", sa.Integer(), server_default="0", nullable=False))
        batch_op.add_column(sa.Column("choice_group", sa.String(length=60), nullable=True))
        batch_op.add_column(sa.Column("choice_option", sa.String(length=60), nullable=True))
        batch_op.drop_constraint("uq_version_subject", type_="unique")
        batch_op.drop_constraint("uq_version_subject_position", type_="unique")
        batch_op.create_unique_constraint(
            "uq_version_subject_semester",
            ["syllabus_version_id", "semester", "subject_id"],
        )
        batch_op.create_unique_constraint(
            "uq_version_subject_semester_position",
            ["syllabus_version_id", "semester", "position"],
        )
        batch_op.create_check_constraint("ck_version_subject_semester", "semester BETWEEN 1 AND 12")
        batch_op.create_check_constraint(
            "ck_version_subject_choice_pair",
            "(choice_group IS NULL AND choice_option IS NULL) OR "
            "(choice_group IS NOT NULL AND choice_option IS NOT NULL)",
        )

    op.create_table(
        "student_subject_enrollments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("semester_offering_id", sa.Integer(), nullable=False),
        sa.Column("version_subject_id", sa.Integer(), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("selected_by_user_id", sa.Integer(), nullable=True),
        sa.Column("selected_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("deselected_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["semester_offering_id"], ["semester_offerings.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["version_subject_id"], ["syllabus_version_subjects.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["selected_by_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "semester_offering_id", "version_subject_id", name="uq_student_subject_enrollment"),
    )
    op.create_index(
        "ix_student_subject_enrollments_user_offering_active",
        "student_subject_enrollments",
        ["user_id", "semester_offering_id", "is_active"],
    )


def downgrade() -> None:
    # Check whether the old single-semester uniqueness rules can be restored
    # before dropping any enrolment/history table. A blocked downgrade must not
    # remove student subject-selection history as a side effect.
    bind = op.get_bind()
    duplicate_subject = bind.execute(sa.text(
        "SELECT syllabus_version_id, subject_id FROM syllabus_version_subjects "
        "GROUP BY syllabus_version_id, subject_id HAVING COUNT(*) > 1 LIMIT 1"
    )).first()
    duplicate_position = bind.execute(sa.text(
        "SELECT syllabus_version_id, position FROM syllabus_version_subjects "
        "GROUP BY syllabus_version_id, position HAVING COUNT(*) > 1 LIMIT 1"
    )).first()
    if duplicate_subject or duplicate_position:
        raise RuntimeError(
            "Cannot downgrade semester-aware syllabus placements: the version contains "
            "subject or position duplicates across semesters. Archive/rebuild the draft first."
        )
    op.drop_index("ix_student_subject_enrollments_user_offering_active", table_name="student_subject_enrollments")
    op.drop_table("student_subject_enrollments")
    with op.batch_alter_table("syllabus_version_subjects") as batch_op:
        batch_op.drop_constraint("ck_version_subject_choice_pair", type_="check")
        batch_op.drop_constraint("ck_version_subject_semester", type_="check")
        batch_op.drop_constraint("uq_version_subject_semester", type_="unique")
        batch_op.drop_constraint("uq_version_subject_semester_position", type_="unique")
        batch_op.create_unique_constraint("uq_version_subject", ["syllabus_version_id", "subject_id"])
        batch_op.create_unique_constraint("uq_version_subject_position", ["syllabus_version_id", "position"])
        batch_op.drop_column("choice_option")
        batch_op.drop_column("choice_group")
        batch_op.drop_column("credits")
        batch_op.drop_column("semester")
