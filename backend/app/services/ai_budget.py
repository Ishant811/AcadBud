"""Shared provider-call reservations, committed before any billable operation."""
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from sqlalchemy import func, select, update
from app.models import AIUsageRecord, User


class AIBudgetExceeded(Exception):
    def __init__(self, retry_after):
        self.retry_after = retry_after


def reserve_ai_request(db, user_id, *, model, limit, now=None):
    dialect = db.get_bind().dialect.name
    # PostgreSQL serializes only this account. SQLite's write lock serializes
    # reservations database-wide; FOR UPDATE alone is ignored by SQLite.
    if dialect in {"postgresql", "sqlite"}:
        # The no-op write also makes stale PostgreSQL repeatable-read snapshots
        # fail serialization rather than admit against an outdated count.
        exists = db.execute(update(User).where(User.id == user_id).values(id=User.id).execution_options(synchronize_session=False)).rowcount
    else:
        raise RuntimeError("AI budgets require SQLite or PostgreSQL")
    if not exists:
        db.rollback()
        raise ValueError("AI account is unavailable")
    now = now or datetime.now(timezone.utc)
    start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    end = start + timedelta(days=1)
    used = db.scalar(select(func.count(AIUsageRecord.id)).where(
        AIUsageRecord.user_id == user_id,
        AIUsageRecord.created_at >= start,
        AIUsageRecord.created_at < end,
    )) or 0
    if used >= limit:
        db.rollback()
        raise AIBudgetExceeded(max(1, int((end - now).total_seconds())))
    usage = AIUsageRecord(user_id=user_id, provider="gemini", model=model,
                          status="reserved", request_id=str(uuid4()), created_at=now)
    db.add(usage)
    db.flush()
    usage_id = usage.id
    db.commit()  # Release the lock before network I/O; crashes cannot refund usage.
    return usage_id


def complete_ai_request(db, usage_id, *, status, duration_ms):
    if status not in {"success", "error"}:
        raise ValueError("Unsupported AI completion status")
    db.execute(update(AIUsageRecord).where(
        AIUsageRecord.id == usage_id, AIUsageRecord.status == "reserved",
    ).values(status=status, duration_ms=duration_ms))
    db.commit()
