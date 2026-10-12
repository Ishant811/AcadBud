"""Add structured question authoring fields and contributor grants."""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "d91a7e6c4b20"
down_revision: Union[str, None] = "b73a9f4d2c11"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("questions", sa.Column("paper_code", sa.String(length=80), nullable=True))
    with op.batch_alter_table("questions") as batch_op:
        batch_op.add_column(sa.Column("created_by_user_id", sa.Integer(), nullable=True))
        batch_op.create_foreign_key("fk_questions_created_by_user_id_users", "users", ["created_by_user_id"], ["id"])
    op.add_column("questions", sa.Column("question_type", sa.String(length=24), server_default="descriptive", nullable=False))
    op.add_column("questions", sa.Column("options", sa.JSON(), nullable=True))
    op.add_column("questions", sa.Column("answer_text", sa.Text(), nullable=True))
    op.add_column("questions", sa.Column("solution_text", sa.Text(), nullable=True))
    op.add_column("questions", sa.Column("matrix_data", sa.JSON(), nullable=True))
    op.add_column("questions", sa.Column("content_blocks", sa.JSON(), nullable=True))
    op.create_table(
        "question_bank_contributors",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("granted_by_user_id", sa.Integer(), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["granted_by_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", name="uq_question_bank_contributors_user"),
    )
    op.create_index("ix_question_bank_contributors_user_id", "question_bank_contributors", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_question_bank_contributors_user_id", table_name="question_bank_contributors")
    op.drop_table("question_bank_contributors")
    with op.batch_alter_table("questions") as batch_op:
        batch_op.drop_constraint("fk_questions_created_by_user_id_users", type_="foreignkey")
        batch_op.drop_column("created_by_user_id")
    for name in ("content_blocks", "matrix_data", "solution_text", "answer_text", "options", "question_type", "paper_code"):
        op.drop_column("questions", name)
