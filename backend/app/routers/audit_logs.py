"""Read-only, role-scoped views over the existing audit-event ledger."""
from datetime import date, datetime, time, timedelta, timezone
import json
import re
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import AuditEvent, College, User
from app.services.authorization import can_administer_college, is_platform_admin

router = APIRouter(tags=["Audit logs"])

# Audit metadata is authored by application code, but treat it as untrusted at the
# read boundary: never return credential-like values even if a future writer adds one.
_SENSITIVE_KEY_PARTS = (
    "password", "passwd", "secret", "token", "authorization", "credential",
    "api_key", "apikey", "access_key", "private_key", "cookie", "session_secret",
    "password_hash", "token_hash",
)
_MAX_STRING_LENGTH = 1200
_MAX_LIST_ITEMS = 100
_MAX_DETAILS_BYTES = 8192


def _is_sensitive_key(key: str) -> bool:
    normalized = re.sub(r"[^a-z0-9]", "", key.lower())
    return any(re.sub(r"[^a-z0-9]", "", marker) in normalized for marker in _SENSITIVE_KEY_PARTS)


def _sanitize_detail(value: Any, depth: int = 0) -> Any:
    if depth > 8:
        return "[truncated]"
    if isinstance(value, dict):
        output = {}
        for key, item in list(value.items())[:100]:
            key_string = str(key)[:120]
            output[key_string] = "[REDACTED]" if _is_sensitive_key(key_string) else _sanitize_detail(item, depth + 1)
        return output
    if isinstance(value, (list, tuple)):
        items = [_sanitize_detail(item, depth + 1) for item in value[:_MAX_LIST_ITEMS]]
        if len(value) > _MAX_LIST_ITEMS:
            items.append(f"[and {len(value) - _MAX_LIST_ITEMS} more items]")
        return items
    if isinstance(value, str):
        return value if len(value) <= _MAX_STRING_LENGTH else value[:_MAX_STRING_LENGTH] + "…"
    if value is None or isinstance(value, (int, float, bool)):
        return value
    return str(value)[:_MAX_STRING_LENGTH]


def _safe_event_data(value: dict[str, Any] | None) -> dict[str, Any] | list[Any] | None:
    if value is None:
        return None
    cleaned = _sanitize_detail(value)
    try:
        encoded = json.dumps(cleaned, ensure_ascii=False, separators=(",", ":"))
    except (TypeError, ValueError):
        return {"note": "Event details could not be safely rendered."}
    if len(encoded.encode("utf-8")) > _MAX_DETAILS_BYTES:
        return {"note": "Event details were omitted because they exceed the display limit."}
    return cleaned


def _parse_bounds(from_date: date | None, to_date: date | None) -> tuple[datetime | None, datetime | None]:
    if from_date and to_date and to_date < from_date:
        raise HTTPException(status_code=422, detail="to_date must be on or after from_date")
    start = datetime.combine(from_date, time.min, tzinfo=timezone.utc) if from_date else None
    end = datetime.combine(to_date + timedelta(days=1), time.min, tzinfo=timezone.utc) if to_date else None
    return start, end


def _list_events(
    db: Session,
    *,
    forced_college_id: int | None,
    q: str | None,
    action: str | None,
    resource_type: str | None,
    actor_user_id: int | None,
    college_id: int | None,
    from_date: date | None,
    to_date: date | None,
    limit: int,
    offset: int,
) -> dict[str, Any]:
    # The college-admin path pins the scope in server code. Query-string filters
    # can never widen it to another college or to platform-wide events.
    effective_college_id = forced_college_id if forced_college_id is not None else college_id
    start, end = _parse_bounds(from_date, to_date)
    filters = []
    if effective_college_id is not None:
        filters.append(AuditEvent.college_id == effective_college_id)
    if action:
        filters.append(AuditEvent.action.ilike(f"%{action.strip()[:80]}%"))
    if resource_type:
        filters.append(AuditEvent.resource_type == resource_type.strip()[:40])
    if actor_user_id is not None:
        filters.append(AuditEvent.actor_user_id == actor_user_id)
    if start:
        filters.append(AuditEvent.created_at >= start)
    if end:
        filters.append(AuditEvent.created_at < end)
    needle = (q or "").strip()[:160]
    if needle:
        pattern = f"%{needle}%"
        filters.append(or_(
            AuditEvent.action.ilike(pattern),
            AuditEvent.resource_type.ilike(pattern),
            AuditEvent.resource_id.ilike(pattern),
            User.email.ilike(pattern),
            College.name.ilike(pattern),
        ))

    count_stmt = select(func.count(AuditEvent.id)).select_from(AuditEvent).outerjoin(
        User, User.id == AuditEvent.actor_user_id
    ).outerjoin(College, College.id == AuditEvent.college_id)
    if filters:
        count_stmt = count_stmt.where(*filters)
    total = int(db.scalar(count_stmt) or 0)

    statement = select(AuditEvent, User.email, College.name).outerjoin(
        User, User.id == AuditEvent.actor_user_id
    ).outerjoin(College, College.id == AuditEvent.college_id)
    if filters:
        statement = statement.where(*filters)
    rows = db.execute(
        statement.order_by(AuditEvent.created_at.desc(), AuditEvent.id.desc())
        .limit(limit).offset(offset)
    ).all()
    items = []
    for event, actor_email, college_name in rows:
        items.append({
            "id": event.id,
            "actor_user_id": event.actor_user_id,
            "actor_email": actor_email,
            "college_id": event.college_id,
            "college_name": college_name,
            "action": event.action,
            "resource_type": event.resource_type,
            "resource_id": event.resource_id,
            "event_data": _safe_event_data(event.event_data),
            "created_at": event.created_at,
        })
    return {"items": items, "total": total, "limit": limit, "offset": offset}


@router.get("/admin/audit-events")
def list_platform_audit_events(
    q: str | None = None,
    action: str | None = None,
    resource_type: str | None = None,
    actor_user_id: int | None = Query(default=None, ge=1),
    college_id: int | None = Query(default=None, ge=1),
    from_date: date | None = None,
    to_date: date | None = None,
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Search platform-wide audit events. Requires an explicit PlatformAdmin grant."""
    if not is_platform_admin(db, user.id):
        raise HTTPException(status_code=403, detail="Platform admin access required")
    if college_id is not None and db.get(College, college_id) is None:
        raise HTTPException(status_code=404, detail="College not found")
    return _list_events(
        db, forced_college_id=None, q=q, action=action, resource_type=resource_type,
        actor_user_id=actor_user_id, college_id=college_id, from_date=from_date,
        to_date=to_date, limit=limit, offset=offset,
    )


@router.get("/admin/college-admin/colleges/{college_id}/audit-events")
def list_college_audit_events(
    college_id: int,
    q: str | None = None,
    action: str | None = None,
    resource_type: str | None = None,
    actor_user_id: int | None = Query(default=None, ge=1),
    from_date: date | None = None,
    to_date: date | None = None,
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List audit events for one explicitly granted college; scope cannot be widened."""
    if db.get(College, college_id) is None or not can_administer_college(db, user.id, college_id):
        raise HTTPException(status_code=404, detail="College scope not found")
    return _list_events(
        db, forced_college_id=college_id, q=q, action=action, resource_type=resource_type,
        actor_user_id=actor_user_id, college_id=None, from_date=from_date,
        to_date=to_date, limit=limit, offset=offset,
    )
