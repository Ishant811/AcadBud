from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import config
from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.models import AccountSecurityState, AuditEvent, AuthIdentity, AuthSession, User
from app.services.auth_sessions import record_session, revoke_sessions, utc
from app.services.auth_identity import has_supabase_identity
from app.services.rate_limiter import RateLimitRule, enforce_rate_limits

router = APIRouter(prefix="/me/security", tags=["Account security"])


class RevokeSessionsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    scope: Literal["others", "all"] = "others"


class ChangePasswordIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    current_password: SecretStr = Field(min_length=1, max_length=128)
    new_password: SecretStr = Field(min_length=12, max_length=128)


def current_session(db, user):
    row = db.get(AuthSession, db.info.get("auth_session_id")) if db.info.get("auth_session_id") else None
    if row is None or row.user_id != user.id or row.revoked_at is not None or utc(row.expires_at) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Sign in again to manage account security")
    return row


@router.get("")
def security_overview(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    current = current_session(db, user)
    active = [AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None), AuthSession.expires_at > datetime.now(timezone.utc)]
    rows = db.scalars(select(AuthSession).where(*active).order_by(AuthSession.created_at.desc()).limit(50)).all()
    identity = db.scalar(select(AuthIdentity).where(AuthIdentity.user_id == user.id, AuthIdentity.provider == "supabase", AuthIdentity.email_at_link == user.email))
    state = db.get(AccountSecurityState, user.id)
    events = db.scalars(select(AuditEvent).where(AuditEvent.actor_user_id == user.id, AuditEvent.action.in_(["auth.session_started", "auth.sessions_revoked", "auth.password_changed"])).order_by(AuditEvent.created_at.desc(), AuditEvent.id.desc()).limit(10)).all()
    return {
        "provider": current.provider,
        "email": user.email,
        "email_verified": identity is not None,
        "email_verified_at": utc(identity.email_verified_at) if identity else None,
        "email_verification_available": bool(config.AUTH_MODE in {"hybrid", "supabase"} and config.SUPABASE_AUTH_CONFIGURED),
        "local_password_available": current.provider == "legacy" and bool(user.password_hash) and config.AUTH_MODE in {"legacy", "hybrid"} and not has_supabase_identity(db, user.id),
        "password_changed_at": utc(state.password_changed_at) if state else None,
        "current_session_id": current.id,
        "session_count": db.scalar(select(func.count()).select_from(AuthSession).where(*active)) or 0,
        "sessions": [{"id": row.id, "provider": row.provider, "device_label": row.device_label, "created_at": utc(row.created_at), "expires_at": utc(row.expires_at), "current": row.id == current.id} for row in rows],
        "recent_activity": [{"id": event.id, "action": event.action, "created_at": utc(event.created_at)} for event in events],
    }


@router.post("/sessions/revoke")
def revoke_many(body: RevokeSessionsIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = current_session(db, user)
    result = revoke_sessions(db, user, current_id=row.id, scope=body.scope)
    db.commit()
    return result


@router.delete("/sessions/{session_id}")
def revoke_one(session_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = current_session(db, user)
    result = revoke_sessions(db, user, current_id=row.id, target_id=session_id)
    db.commit()
    return result


@router.post("/sign-out")
def sign_out(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = current_session(db, user)
    result = revoke_sessions(db, user, current_id=row.id, target_id=row.id)
    db.commit()
    return result


@router.post("/password")
def change_password(body: ChangePasswordIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = current_session(db, user)
    if row.provider != "legacy" or config.AUTH_MODE not in {"legacy", "hybrid"} or not user.password_hash:
        raise HTTPException(status_code=409, detail="This password is managed by your authentication provider")
    enforce_rate_limits(db, request, action="password_change", rules=(RateLimitRule(scope="account", limit=6, window_seconds=900, identity=str(user.id)),))
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    db.refresh(user)
    db.refresh(row)
    current_session(db, user)
    if has_supabase_identity(db, user.id):
        raise HTTPException(status_code=409, detail="This password is managed by your authentication provider")
    if not verify_password(body.current_password.get_secret_value(), user.password_hash):
        # A wrong current password is not a failed bearer session.
        raise HTTPException(status_code=400, detail="Your current password was not accepted")
    if body.current_password.get_secret_value() == body.new_password.get_secret_value():
        raise HTTPException(status_code=422, detail="Choose a different new password")
    user.password_hash = hash_password(body.new_password.get_secret_value())
    revoke_sessions(db, user, current_id=row.id, scope="all")
    db.flush()
    state = db.get(AccountSecurityState, user.id)
    state.password_changed_at = datetime.now(timezone.utc)
    replacement = record_session(db, user, provider="legacy", request=request)
    token = create_access_token(user.id, session_id=replacement.id)
    db.add(AuditEvent(actor_user_id=user.id, college_id=user.college_id, action="auth.password_changed", resource_type="user", resource_id=str(user.id), event_data={"other_sessions_revoked": True}))
    db.commit()
    return {"access_token": token, "token_type": "bearer", "message": "Password changed. Other AcadBud sessions have been signed out."}
