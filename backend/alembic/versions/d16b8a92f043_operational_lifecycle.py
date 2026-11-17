"""Account suspension and fenced PDF processing leases; no historical backfill."""
from alembic import op
import sqlalchemy as sa

revision = "d16b8a92f043"
down_revision = "c95d6e1f402a"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("deactivated_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("pdf_import_jobs", sa.Column("processing_token", sa.String(32), nullable=True))
    op.add_column("pdf_import_jobs", sa.Column("processing_started_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index("ix_pdf_jobs_status_started", "pdf_import_jobs", ["status", "processing_started_at"])


def downgrade():
    op.drop_index("ix_pdf_jobs_status_started", table_name="pdf_import_jobs")
    with op.batch_alter_table("pdf_import_jobs") as batch:
        batch.drop_column("processing_started_at")
        batch.drop_column("processing_token")
    with op.batch_alter_table("users") as batch:
        batch.drop_column("deactivated_at")
