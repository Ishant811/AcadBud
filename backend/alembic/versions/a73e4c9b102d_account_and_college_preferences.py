"""Persist account and institution preferences without modifying existing records."""
from alembic import op
import sqlalchemy as sa

revision = "a73e4c9b102d"
down_revision = "f6a1d3c8b207"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("user_preferences", sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True), sa.Column("values", sa.JSON(), nullable=False))
    op.create_table("college_preferences", sa.Column("college_id", sa.Integer(), sa.ForeignKey("colleges.id", ondelete="CASCADE"), primary_key=True), sa.Column("values", sa.JSON(), nullable=False))


def downgrade():
    op.drop_table("college_preferences")
    op.drop_table("user_preferences")
