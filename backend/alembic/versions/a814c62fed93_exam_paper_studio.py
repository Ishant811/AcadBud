"""Add source papers, private working copies and published paper positions."""
from alembic import op
import sqlalchemy as sa

revision = "a814c62fed93"
down_revision = "e39f7b16c205"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("exam_papers",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("identity", sa.String(64), nullable=False, unique=True),
        sa.Column("owner_id", sa.Integer, sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("issuer", sa.String(100), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("subject_code", sa.String(40), nullable=False),
        sa.Column("session", sa.String(24), nullable=False),
        sa.Column("paper_code", sa.String(80), nullable=False),
        sa.Column("exam_year", sa.Integer, nullable=False),
        sa.Column("total_parts", sa.Integer),
        sa.Column("exam_type", sa.String(20), nullable=False),
        sa.Column("source_url", sa.String(1000), nullable=False),
        sa.Column("revision", sa.Integer, nullable=False),
        sa.Column("draft", sa.JSON))
    op.create_table("exam_paper_entries",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("paper_id", sa.Integer, sa.ForeignKey("exam_papers.id"), nullable=False),
        sa.Column("reference", sa.String(10), nullable=False),
        sa.Column("printed_reference", sa.String(10), nullable=False),
        sa.Column("marks", sa.Integer, nullable=False),
        sa.Column("position", sa.Integer, nullable=False),
        sa.Column("section", sa.String(100), nullable=False),
        sa.Column("choice_group", sa.String(100), nullable=False),
        sa.Column("translation", sa.String),
        sa.Column("image_description", sa.String),
        sa.Column("question_id", sa.Integer, sa.ForeignKey("questions.id")),
        sa.UniqueConstraint("paper_id", "reference"), sa.UniqueConstraint("paper_id", "question_id"))
    op.create_index("ix_exam_paper_entries_paper_id", "exam_paper_entries", ["paper_id"])
    op.create_index("ix_exam_paper_entries_question_id", "exam_paper_entries", ["question_id"])
    if op.get_bind().dialect.name == "postgresql":
        for table in ("exam_papers", "exam_paper_entries"):
            op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
            op.execute(f"REVOKE ALL ON TABLE {table} FROM PUBLIC")
            for role in ("anon", "authenticated"):
                op.execute(f"""DO $$ BEGIN
                    IF EXISTS (SELECT FROM pg_roles WHERE rolname = '{role}') THEN
                        REVOKE ALL ON TABLE {table} FROM {role};
                        REVOKE ALL ON SEQUENCE {table}_id_seq FROM {role};
                    END IF;
                END $$""")


def downgrade():
    op.drop_table("exam_paper_entries")
    op.drop_table("exam_papers")
