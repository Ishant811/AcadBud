"""Read-only, role-scoped views over the existing audit-event ledger."""
from datetime import date, datetime, time, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select, not_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import AuditEvent, College, User
from app.services.authorization import can_administer_college, is_platform_admin
from app.services.audit import (
    _safe_event_data, presentation, humanize, category_for, action_label,
    CATEGORY_PREFIXES, CATEGORY_LABELS,
)

router = APIRouter(tags=["Audit logs"])

def _parse_bounds(from_date: date | None, to_date: date | None) -> tuple[datetime | None, datetime | None]:
    if from_date and to_date and to_date < from_date:
        raise HTTPException(status_code=422, detail="to_date must be on or after from_date")
    start = datetime.combine(from_date, time.min, tzinfo=timezone.utc) if from_date else None
    end = datetime.combine(to_date + timedelta(days=1), time.min, tzinfo=timezone.utc) if to_date and to_date < date.max else None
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
    category: str | None = None,
) -> dict[str, Any]:
    # The college-admin path pins the scope in server code. Query-string filters
    # can never widen it to another college or to platform-wide events.
    effective_college_id = forced_college_id if forced_college_id is not None else college_id
    start, end = _parse_bounds(from_date, to_date)
    filters = []
    if category:
        if category not in CATEGORY_LABELS:
            raise HTTPException(status_code=422, detail="Unknown audit category")
        def in_category(prefixes):
            return or_(*(AuditEvent.action.startswith(prefix, autoescape=True) for prefix in prefixes))
        if category == "other":
            filters.append(not_(or_(*(in_category(prefixes) for prefixes in CATEGORY_PREFIXES.values()))))
        else:
            filters.append(in_category(CATEGORY_PREFIXES[category]))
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
        # Literal search: SQL wildcard characters in names are not wildcards.
        literal = needle.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        pattern = f"%{literal}%"
        filters.append(or_(
            *(column.ilike(pattern, escape="\\") for column in (
                AuditEvent.action, AuditEvent.resource_type, AuditEvent.resource_id,
                User.email, User.full_name, College.name,
                AuditEvent.event_data["_audit"]["actor"]["name"].as_string(),
                AuditEvent.event_data["_audit"]["actor"]["email"].as_string(),
                AuditEvent.event_data["_audit"]["target"].as_string(),
                AuditEvent.event_data["_audit"]["college"].as_string(),
            )),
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
            "created_at": event.created_at.replace(tzinfo=timezone.utc) if event.created_at and event.created_at.tzinfo is None else event.created_at,
            **presentation(event, actor_email, college_name),
        })
    # Filter choices use the same authorized scope, never other colleges' data.
    choices = select(AuditEvent.action, AuditEvent.resource_type).distinct()
    if effective_college_id is not None:
        choices = choices.where(AuditEvent.college_id == effective_college_id)
    choices = db.execute(choices.order_by(AuditEvent.action)).all()
    return {"items": items, "total": total, "limit": limit, "offset": offset,
            "filter_options": {
                "actions": [{"value": action, "label": action_label(action), "category": category_for(action)} for action in sorted({row[0] for row in choices})],
                "resources": [{"value": resource, "label": humanize(resource)} for resource in sorted({row[1] for row in choices})],
            }}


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
    category: str | None = None,
):
    """Search platform-wide audit events. Requires an explicit PlatformAdmin grant."""
    if not is_platform_admin(db, user.id):
        raise HTTPException(status_code=403, detail="Platform admin access required")
    if college_id is not None and db.get(College, college_id) is None:
        raise HTTPException(status_code=404, detail="College not found")
    return _list_events(
        db, forced_college_id=None, q=q, action=action, resource_type=resource_type,
        actor_user_id=actor_user_id, college_id=college_id, from_date=from_date,
        to_date=to_date, limit=limit, offset=offset, category=category,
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
    category: str | None = None,
):
    """List audit events for one explicitly granted college; scope cannot be widened."""
    if db.get(College, college_id) is None or not can_administer_college(db, user.id, college_id):
        raise HTTPException(status_code=404, detail="College scope not found")
    return _list_events(
        db, forced_college_id=college_id, q=q, action=action, resource_type=resource_type,
        actor_user_id=actor_user_id, college_id=None, from_date=from_date,
        to_date=to_date, limit=limit, offset=offset, category=category,
    )
