"""AcadBud session tracking and immediate application-level revocation.

No access/refresh tokens, raw user agents or IP addresses are stored here.
Provider-session tombstones and authentication cutoffs prevent an old provider
JWT from enrolling itself again after revocation, even after a token refresh.
"""
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import select, update

from app.core.config import ACCESS_TOKEN_EXPIRE_MINUTES
from app.models import AccountSecurityState, AuditEvent, AuthSession, User


def utc(value):
    return value.replace(tzinfo=timezone.utc) if value and value.tzinfo is None else value


def device_label(request):
    agent = request.headers.get("user-agent", "") if request is not None else ""
    browser = next((label for marker, label in (("Edg/", "Edge"), ("Firefox/", "Firefox"), ("Chrome/", "Chrome"), ("Safari/", "Safari")) if marker in agent), "Browser")
    platform = next((label for marker, label in (("iPad", "iPad"), ("iPhone", "iPhone"), ("Android", "Android"), ("Windows", "Windows"), ("Macintosh", "macOS"), ("Linux", "Linux")) if marker in agent), "device")
    return f"{browser} on {platform}"


def provider_details(claims):
    try:
        session_id = str(UUID(str(claims.get("session_id", ""))))
    except (ValueError, TypeError, AttributeError) as exc:
        raise HTTPException(status_code=401, detail="The provider session has no valid session ID. Sign in again.") from exc
    methods = claims.get("amr")
    timestamps = [item["timestamp"] for item in methods if isinstance(item, dict) and type(item.get("timestamp")) is int and item["timestamp"] > 0] if isinstance(methods, list) else []
    if not timestamps or min(timestamps) > int(datetime.now(timezone.utc).timestamp()) + 5:
        raise HTTPException(status_code=401, detail="The provider session has no valid authentication time. Sign in again.")
    return session_id, min(timestamps)


def record_session(db, user, *, provider, request=None, provider_session_id=None):
    if user.deactivated_at is not None:
        raise HTTPException(status_code=401, detail="This account is unavailable. Contact support.")
    now = datetime.now(timezone.utc)
    row = AuthSession(id=str(uuid4()), user_id=user.id, provider=provider,
                      provider_session_id=provider_session_id, device_label=device_label(request),
                      created_at=now, expires_at=now + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    db.add(row)
    db.add(AuditEvent(actor_user_id=user.id, college_id=user.college_id, action="auth.session_started",
                      resource_type="auth_session", resource_id=row.id,
                      event_data={"provider": provider, "device": row.device_label}))
    return row


def register_provider_session(db, user, claims, request=None):
    if user.deactivated_at is not None:
        raise HTTPException(status_code=401, detail="This account is unavailable. Contact support.")
    provider_id, authenticated_at = provider_details(claims)
    # Serialise enrollment against revocation, including the first security row.
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    row = db.scalar(select(AuthSession).where(AuthSession.provider == "supabase", AuthSession.provider_session_id == provider_id))
    if row is not None:
        if row.user_id != user.id or row.revoked_at is not None or utc(row.expires_at) <= datetime.now(timezone.utc):
            raise HTTPException(status_code=401, detail="This AcadBud session ended. Sign in again.")
        return row
    state = db.get(AccountSecurityState, user.id)
    if state and authenticated_at <= state.revoked_before_epoch:
        raise HTTPException(status_code=401, detail="Older sessions were revoked. Sign in again with your credentials.")
    return record_session(db, user, provider="supabase", request=request, provider_session_id=provider_id)


def require_session(db, user, *, provider, session_id):
    if user.deactivated_at is not None:
        raise HTTPException(status_code=401, detail="This account is unavailable. Contact support.")
    if provider == "legacy":
        row = db.get(AuthSession, session_id) if isinstance(session_id, str) else None
    else:
        row = db.scalar(select(AuthSession).where(AuthSession.provider == provider, AuthSession.provider_session_id == session_id)) if isinstance(session_id, str) else None
    if row is None or row.user_id != user.id or row.provider != provider or row.revoked_at is not None or utc(row.expires_at) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Your AcadBud session ended. Sign in again.")
    db.info["auth_session_id"] = row.id
    db.info["auth_provider"] = provider
    return row


def revoke_sessions(db, user, *, current_id, scope="others", target_id=None):
    if target_id is None and scope not in {"others", "all"}:
        raise ValueError("Unsupported session revocation scope")
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    now = datetime.now(timezone.utc)
    conditions = [AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None)]
    if target_id is not None:
        target = db.get(AuthSession, target_id)
        if target is None or target.user_id != user.id:
            raise HTTPException(status_code=404, detail="Session not found")
        conditions.append(AuthSession.id == target_id)
    elif scope == "others":
        conditions.append(AuthSession.id != current_id)
    if target_id is None:
        state = db.get(AccountSecurityState, user.id)
        if state is None:
            state = AccountSecurityState(user_id=user.id)
            db.add(state)
        state.revoked_before_epoch = int(now.timestamp())
    result = db.execute(update(AuthSession).where(*conditions).values(revoked_at=now))
    db.add(AuditEvent(actor_user_id=user.id, college_id=user.college_id, action="auth.sessions_revoked",
                      resource_type="auth_session", resource_id=target_id,
                      event_data={"scope": "single" if target_id else scope, "revoked_count": result.rowcount}))
    return {"revoked_count": result.rowcount, "current_session_revoked": target_id == current_id or (target_id is None and scope == "all")}
