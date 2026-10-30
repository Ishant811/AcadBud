"""Add query indexes for audit-event history.

Revision ID: c71a6d8e2f90
Revises: f18c7a9d2e41
Create Date: 2026-10-20
"""
from alembic import op

revision = "c71a6d8e2f90"
down_revision = "f18c7a9d2e41"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index("ix_audit_events_created_at", "audit_events", ["created_at"])
    op.create_index("ix_audit_events_college_created_at", "audit_events", ["college_id", "created_at"])
    op.create_index("ix_audit_events_action_created_at", "audit_events", ["action", "created_at"])
    op.create_index("ix_audit_events_actor_created_at", "audit_events", ["actor_user_id", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_audit_events_actor_created_at", table_name="audit_events")
    op.drop_index("ix_audit_events_action_created_at", table_name="audit_events")
    op.drop_index("ix_audit_events_college_created_at", table_name="audit_events")
    op.drop_index("ix_audit_events_created_at", table_name="audit_events")
