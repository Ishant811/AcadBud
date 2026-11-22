from datetime import datetime, timedelta, timezone
import hashlib
import secrets

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin
from app.models import (
    AppSetting, AuditEvent, BetaAccessRequest, Cohort, College,
    OnboardingInvitation, User, BlockedEmailDomain,
)
from app.services.access_policy import current_registration_mode
from app.services.rate_limiter import RateLimitRule, enforce_rate_limits
from app.services.turnstile import verify_turnstile
from app.services.email_domain_policy import ensure_email_domain_allowed
from app.schemas.beta import (
    BetaAccessDecisionIn, BetaAccessRequestIn, BetaAccessRequestOut,
    RegistrationPolicyIn, RegistrationPolicyOut,
    BlockedEmailDomainIn, BlockedEmailDomainOut, BlockedEmailDomainStatusIn,
)

router = APIRouter(tags=["AcadBud Beta"])
admin_router = APIRouter(prefix="/admin", tags=["Beta administration"])
@router.get("/public/access-policy", response_model=RegistrationPolicyOut)
def public_access_policy(db: Session = Depends(get_db)):
    mode = current_registration_mode(db)
    return RegistrationPolicyOut(registration_mode=mode, access_requests_enabled=True)


@router.post("/public/beta-access-requests", status_code=202)
def create_beta_access_request(body: BetaAccessRequestIn, db: Session = Depends(get_db), request: Request = None):
    email = str(body.email).strip().lower()
    enforce_rate_limits(db, request, action="beta_access_request", rules=(
        RateLimitRule(scope="ip", limit=6, window_seconds=3600),
        RateLimitRule(scope="email", limit=3, window_seconds=3600, identity=email),
    ))
    verify_turnstile(body.captcha_token, request, expected_action="beta_access_request")
    ensure_email_domain_allowed(db, email)
    # Do not disclose whether an email already has an account. A registered user
    # should use login and the authenticated cohort-access workflow instead.
    existing_user = db.scalars(select(User.id).where(User.email == email)).first()
    if existing_user:
        return {"status": "received", "message": "If this address needs beta access, the request will be reviewed."}

    cohort = db.get(Cohort, body.cohort_id)
    if cohort is None:
        raise HTTPException(status_code=422, detail="Select a valid college cohort")
    college = db.get(College, cohort.college_id)
    if college is None:
        raise HTTPException(status_code=422, detail="The selected cohort is not available")

    pending = db.scalars(select(BetaAccessRequest).where(
        BetaAccessRequest.email == email,
        BetaAccessRequest.status == "pending",
    )).first()
    if pending:
        return {"status": "received", "message": "A request for this address is already awaiting review."}

    request = BetaAccessRequest(
        full_name=body.full_name.strip(), email=email, cohort_id=cohort.id,
        note=body.note.strip() if body.note and body.note.strip() else None,
    )
    db.add(request)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="A request for this address is already awaiting review") from exc
    return {"status": "received", "message": "Your request has been received. Access is granted only after review and an invitation."}


@admin_router.get("/access-policy", response_model=RegistrationPolicyOut)
def get_access_policy(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    return RegistrationPolicyOut(registration_mode=current_registration_mode(db), access_requests_enabled=True)


@admin_router.put("/access-policy", response_model=RegistrationPolicyOut)
def update_access_policy(
    body: RegistrationPolicyIn,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    setting = db.get(AppSetting, "registration_mode")
    if setting is None:
        setting = AppSetting(key="registration_mode", value=body.registration_mode)
        db.add(setting)
    else:
        setting.value = body.registration_mode
    db.add(AuditEvent(
        actor_user_id=user.id, action="registration_policy.updated",
        resource_type="app_setting", resource_id="registration_mode",
        event_data={"registration_mode": body.registration_mode},
    ))
    db.commit()
    return RegistrationPolicyOut(registration_mode=body.registration_mode, access_requests_enabled=True)


@admin_router.get("/beta-access-requests", response_model=list[BetaAccessRequestOut])
def list_beta_access_requests(
    status: str = Query("pending", pattern="^(pending|approved|rejected|all)$"),
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = select(BetaAccessRequest).order_by(BetaAccessRequest.created_at.desc(), BetaAccessRequest.id.desc())
    if status != "all":
        query = query.where(BetaAccessRequest.status == status)
    return list(db.scalars(query.limit(200)))


@admin_router.post("/beta-access-requests/{request_id}/decision")
def decide_beta_access_request(
    request_id: int,
    body: BetaAccessDecisionIn,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    request = db.get(BetaAccessRequest, request_id)
    if request is None:
        raise HTTPException(status_code=404, detail="Beta access request not found")
    if request.status != "pending":
        raise HTTPException(status_code=409, detail="This beta request has already been reviewed")
    cohort = db.get(Cohort, request.cohort_id)
    if cohort is None:
        raise HTTPException(status_code=409, detail="The requested cohort is no longer available")
    if body.decision == "approved":
        ensure_email_domain_allowed(db, request.email)
    if db.scalars(select(User.id).where(User.email == request.email)).first() is not None:
        raise HTTPException(status_code=409, detail="This email already has an account; ask the user to sign in and request class access")

    now = datetime.now(timezone.utc)
    token = None
    invitation = None
    if body.decision == "approved":
        # Revoke older unused invites for this email so only the newest approval
        # token remains redeemable.
        previous_invitations = db.scalars(select(OnboardingInvitation).where(
            OnboardingInvitation.email == request.email,
            OnboardingInvitation.used_at.is_(None),
            OnboardingInvitation.revoked_at.is_(None),
        )).all()
        for previous in previous_invitations:
            previous.revoked_at = now
        token = secrets.token_urlsafe(32)
        invitation = OnboardingInvitation(
            email=request.email,
            token_hash=hashlib.sha256(token.encode()).hexdigest(),
            role="student", cohort_id=cohort.id, subject_id=None,
            created_by_user_id=user.id, expires_at=now + timedelta(days=7),
        )
        db.add(invitation)
        db.flush()
        request.invitation_id = invitation.id
    request.status = body.decision
    request.reviewed_at = now
    request.reviewed_by_user_id = user.id
    request.review_note = body.note.strip() if body.note and body.note.strip() else None
    db.add(AuditEvent(
        actor_user_id=user.id, college_id=cohort.college_id,
        action=f"beta_access_request.{body.decision}",
        resource_type="beta_access_request", resource_id=str(request.id),
        event_data={"email": request.email, "cohort_id": cohort.id, "invitation_id": invitation.id if invitation else None},
    ))
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not save this beta access decision") from exc
    response = {"id": request.id, "status": request.status, "invitation_id": invitation.id if invitation else None}
    if token:
        from app.services.invitation_email import deliver_invitation_email
        delivery = deliver_invitation_email(invitation, token)
        # Raw bearer token is shown only in this response. The database stores its hash.
        response["invitation_token"] = token
        response["email"] = request.email
        response["expires_at"] = invitation.expires_at
        response["delivery_status"] = delivery.status
        response["delivery_note"] = delivery.note
    return response


@admin_router.get("/blocked-email-domains", response_model=list[BlockedEmailDomainOut])
def list_blocked_email_domains(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    from sqlalchemy import select
    return list(db.scalars(select(BlockedEmailDomain).order_by(BlockedEmailDomain.domain)).all())


@admin_router.post("/blocked-email-domains", response_model=BlockedEmailDomainOut, status_code=201)
def add_blocked_email_domain(body: BlockedEmailDomainIn, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    from sqlalchemy import select
    domain = body.domain.strip().lower().rstrip(".")
    existing = db.get(BlockedEmailDomain, domain)
    if existing is not None:
        existing.reason = body.reason.strip() if body.reason and body.reason.strip() else None
        existing.is_active = True
        result = existing
        action = "blocked_email_domain.reactivated"
    else:
        result = BlockedEmailDomain(domain=domain, reason=body.reason.strip() if body.reason and body.reason.strip() else None, is_active=True)
        db.add(result)
        action = "blocked_email_domain.created"
    db.add(AuditEvent(actor_user_id=user.id, action=action, resource_type="blocked_email_domain", resource_id=domain, event_data={"domain": domain, "reason": result.reason}))
    try:
        db.commit()
        db.refresh(result)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not save this email domain") from exc
    return result


@admin_router.patch("/blocked-email-domains/{domain}", response_model=BlockedEmailDomainOut)
def update_blocked_email_domain(domain: str, body: BlockedEmailDomainStatusIn, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    normalized = domain.strip().lower().rstrip(".")
    item = db.get(BlockedEmailDomain, normalized)
    if item is None:
        raise HTTPException(status_code=404, detail="Blocked email domain not found")
    item.is_active = body.is_active
    db.add(AuditEvent(actor_user_id=user.id, action="blocked_email_domain.updated", resource_type="blocked_email_domain", resource_id=normalized, event_data={"is_active": body.is_active}))
    db.commit()
    db.refresh(item)
    return item


@admin_router.delete("/blocked-email-domains/{domain}", status_code=204)
def delete_blocked_email_domain(domain: str, user: User = Depends(require_admin), db: Session = Depends(get_db)):
    normalized = domain.strip().lower().rstrip(".")
    item = db.get(BlockedEmailDomain, normalized)
    if item is None:
        raise HTTPException(status_code=404, detail="Blocked email domain not found")
    db.delete(item)
    db.add(AuditEvent(actor_user_id=user.id, action="blocked_email_domain.deleted", resource_type="blocked_email_domain", resource_id=normalized, event_data={"domain": normalized}))
    db.commit()
    return None
