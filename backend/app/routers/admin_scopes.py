from datetime import datetime, timedelta, timezone
import hashlib
import secrets

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import (
    AuditEvent, ClassMembership, College, Cohort, FacultyAssignment,
    PlatformAdmin, CollegeAdminGrant, SemesterOffering, Subject, User, OnboardingInvitation, University,
)
from app.schemas.admin_scopes import (
    CollegeCreate, CollegeOut, CohortCreate, CohortOut,
    FacultyAssignmentCreate, FacultyAssignmentOut, MembershipCreate,
    MembershipOut, SemesterOfferingCreate, SemesterOfferingOut,
)
from app.schemas.onboarding import InvitationCreate, InvitationCreated, InvitationOut
from app.services.authorization import can_administer_college, is_platform_admin
from app.services.access_policy import current_registration_mode
from app.services.auth_identity import UPGRADE_INVITATION_PREFIX, has_supabase_identity
from app.services.invitation_email import deliver_invitation_email

router = APIRouter(prefix="/admin", tags=["College administration"])


def _require_platform_admin(db: Session, user: User) -> None:
    if not is_platform_admin(db, user.id):
        raise HTTPException(status_code=403, detail="Platform admin access required")


def _conflict(action):
    try:
        result = action()
        return result
    except IntegrityError as exc:
        raise HTTPException(status_code=409, detail="Conflicting record or unique constraint violation") from exc


@router.get("/colleges", response_model=list[CollegeOut])
def list_colleges(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_platform_admin(db, user)
    return db.scalars(select(College).order_by(College.name)).all()


@router.get("/cohorts", response_model=list[CohortOut])
def list_cohorts(college_id: int | None = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_platform_admin(db, user)
    query = select(Cohort)
    if college_id is not None:
        query = query.where(Cohort.college_id == college_id)
    return db.scalars(query.order_by(Cohort.college_id, Cohort.admission_year.desc(), Cohort.branch)).all()


@router.get("/users")
def search_registered_users(
    search: str = "",
    limit: int = 25,
    offset: int = 0,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Search registered accounts and return their current access assignments.

    This endpoint deliberately excludes password hashes and other authentication
    secrets. Search is limited and admin-only to avoid exposing the user directory.
    """
    _require_platform_admin(db, user)
    query = select(User)
    count_query = select(func.count(User.id))
    needle = search.strip().lower()
    if needle:
        clauses = [User.email.ilike(f"%{needle}%")]
        if needle.isdigit():
            clauses.append(User.id == int(needle))
        filter_clause = or_(*clauses)
        query = query.where(filter_clause)
        count_query = count_query.where(filter_clause)
    safe_limit = max(1, min(limit, 50))
    safe_offset = max(0, offset)
    total = db.scalar(count_query) or 0
    users = list(
        db.scalars(
            query.order_by(User.email).limit(safe_limit).offset(safe_offset)
        )
    )
    result = []
    for target in users:
        memberships = list(db.scalars(select(ClassMembership).where(ClassMembership.user_id == target.id)))
        membership_rows = []
        for membership in memberships:
            cohort = db.get(Cohort, membership.cohort_id)
            college = db.get(College, cohort.college_id) if cohort else None
            membership_rows.append({
                "id": membership.id, "cohort_id": membership.cohort_id,
                "college_id": cohort.college_id if cohort else None,
                "college_name": college.name if college else None,
                "branch": cohort.branch if cohort else None,
                "admission_year": cohort.admission_year if cohort else None,
                "role": membership.role, "is_active": membership.is_active,
            })
        assignments = list(db.scalars(select(FacultyAssignment).where(FacultyAssignment.user_id == target.id)))
        assignment_rows = []
        for assignment in assignments:
            cohort = db.get(Cohort, assignment.cohort_id)
            college = db.get(College, cohort.college_id) if cohort else None
            subject = db.get(Subject, assignment.subject_id)
            assignment_rows.append({
                "id": assignment.id, "cohort_id": assignment.cohort_id,
                "college_id": cohort.college_id if cohort else None,
                "college_name": college.name if college else None,
                "branch": cohort.branch if cohort else None,
                "admission_year": cohort.admission_year if cohort else None,
                "subject_id": assignment.subject_id,
                "subject_code": subject.code if subject else None,
                "subject_name": subject.name if subject else None,
                "is_active": assignment.is_active,
            })
        college = db.get(College, target.college_id) if target.college_id is not None else None
        result.append({
            "id": target.id, "email": target.email,
            "college_id": target.college_id,
            "college_name": college.name if college else None,
            "is_platform_admin": db.get(PlatformAdmin, target.id) is not None,
            "memberships": membership_rows,
            "faculty_assignments": assignment_rows,
        })
    return {
        "items": result,
        "total": total,
        "limit": safe_limit,
        "offset": safe_offset,
    }


@router.put("/users/{user_id}/membership")
def assign_user_membership(
    user_id: int,
    body: MembershipCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create/update a user's single active student or CR cohort membership."""
    _require_platform_admin(db, user)
    target = db.get(User, user_id)
    cohort = db.get(Cohort, body.cohort_id)
    if target is None or cohort is None or body.user_id != user_id:
        raise HTTPException(status_code=404, detail="User or cohort not found")
    if target.college_id not in (None, cohort.college_id):
        raise HTTPException(status_code=409, detail="Account belongs to another college; cross-college transfer is not supported here")
    active_faculty = db.scalars(select(FacultyAssignment.id).where(
        FacultyAssignment.user_id == target.id, FacultyAssignment.is_active.is_(True))).first()
    if active_faculty:
        raise HTTPException(status_code=409, detail="Deactivate faculty assignments before assigning a student/CR role")
    membership = db.scalars(select(ClassMembership).where(ClassMembership.user_id == target.id)).first()
    if membership is None:
        membership = ClassMembership(user_id=target.id, cohort_id=cohort.id, role=body.role, is_active=True)
        db.add(membership)
        action = "membership.created"
    else:
        membership.cohort_id = cohort.id
        membership.role = body.role
        membership.is_active = True
        action = "membership.updated"
    target.college_id = cohort.college_id
    return _commit_new(db, membership, user, action, cohort.college_id,
        resource_type="class_membership", event_data={"user_id": target.id, "email": target.email, "cohort_id": cohort.id, "role": body.role})


@router.get("/college-admin/colleges/{college_id}/cohorts", response_model=list[CohortOut])
def list_cohorts_for_college_admin(college_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """List cohorts only within a college the caller is explicitly allowed to administer."""
    if db.get(College, college_id) is None or not can_administer_college(db, user.id, college_id):
        raise HTTPException(status_code=404, detail="College scope not found")
    return db.scalars(select(Cohort).where(Cohort.college_id == college_id).order_by(Cohort.admission_year.desc(), Cohort.branch)).all()


@router.get("/colleges/{college_id}/admins")
def list_college_admins(college_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """List explicit administrators for one college; platform-admin only."""
    _require_platform_admin(db, user)
    if db.get(College, college_id) is None:
        raise HTTPException(status_code=404, detail="College not found")
    rows = db.execute(
        select(CollegeAdminGrant, User.email)
        .join(User, User.id == CollegeAdminGrant.user_id)
        .where(CollegeAdminGrant.college_id == college_id)
        .order_by(User.email)
    ).all()
    return [{"user_id": grant.user_id, "email": email, "college_id": grant.college_id,
             "granted_by_user_id": grant.granted_by_user_id, "created_at": grant.created_at}
            for grant, email in rows]


@router.post("/colleges/{college_id}/admins/{user_id}", status_code=204)
def grant_college_admin(college_id: int, user_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Grant administration for one college without changing the user's legacy role."""
    _require_platform_admin(db, user)
    college = db.get(College, college_id)
    target = db.get(User, user_id)
    if college is None or target is None:
        raise HTTPException(status_code=404, detail="College or user not found")
    existing = db.get(CollegeAdminGrant, (target.id, college.id))
    if existing is None:
        db.add(CollegeAdminGrant(user_id=target.id, college_id=college.id, granted_by_user_id=user.id))
        db.add(AuditEvent(actor_user_id=user.id, college_id=college.id, action="college_admin.granted",
            resource_type="user", resource_id=str(target.id), event_data={"email": target.email}))
        db.commit()
    return Response(status_code=204)


@router.delete("/colleges/{college_id}/admins/{user_id}", status_code=204)
def revoke_college_admin(college_id: int, user_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Revoke only the named college grant; other college grants are unaffected."""
    _require_platform_admin(db, user)
    grant = db.get(CollegeAdminGrant, (user_id, college_id))
    target = db.get(User, user_id)
    if grant is None or target is None:
        raise HTTPException(status_code=404, detail="College admin grant not found")
    db.delete(grant)
    db.add(AuditEvent(actor_user_id=user.id, college_id=college_id, action="college_admin.revoked",
        resource_type="user", resource_id=str(user_id), event_data={"email": target.email}))
    db.commit()
    return Response(status_code=204)


@router.post("/users/{user_id}/platform-admin", status_code=204)
def grant_platform_admin(user_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_platform_admin(db, user)
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    if db.get(PlatformAdmin, target.id) is None:
        db.add(PlatformAdmin(user_id=target.id, granted_by_user_id=user.id))
        db.add(AuditEvent(actor_user_id=user.id, college_id=target.college_id, action="platform_admin.granted",
            resource_type="user", resource_id=str(target.id), event_data={"email": target.email}))
        db.commit()
    return Response(status_code=204)


@router.delete("/users/{user_id}/platform-admin", status_code=204)
def revoke_platform_admin(user_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_platform_admin(db, user)
    if user_id == user.id:
        raise HTTPException(status_code=409, detail="You cannot revoke your own platform-admin access")
    target = db.get(User, user_id)
    admin_record = db.get(PlatformAdmin, user_id)
    if target is None or admin_record is None:
        raise HTTPException(status_code=404, detail="Platform admin not found")
    admin_count = len(list(db.scalars(select(PlatformAdmin.user_id))))
    if admin_count <= 1:
        raise HTTPException(status_code=409, detail="At least one platform admin must remain")
    db.delete(admin_record)
    db.add(AuditEvent(actor_user_id=user.id, college_id=target.college_id, action="platform_admin.revoked",
        resource_type="user", resource_id=str(target.id), event_data={"email": target.email}))
    db.commit()
    return Response(status_code=204)


@router.post("/colleges", response_model=CollegeOut, status_code=201)
def create_college(body: CollegeCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_platform_admin(db, user)
    if body.university_id and db.get(University, body.university_id) is None:
        raise HTTPException(status_code=404, detail="University not found")
    college = College(name=body.name.strip(), slug=body.slug, university_id=body.university_id)
    db.add(college)
    return _commit_new(db, college, user, "college.created")


@router.post("/cohorts", response_model=CohortOut, status_code=201)
def create_cohort(body: CohortCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_platform_admin(db, user)
    if db.get(College, body.college_id) is None:
        raise HTTPException(status_code=404, detail="College not found")
    if body.graduation_year is not None and body.graduation_year < body.admission_year:
        raise HTTPException(status_code=422, detail="graduation_year cannot precede admission_year")
    cohort = Cohort(college_id=body.college_id, branch=body.branch.strip().upper(), admission_year=body.admission_year, graduation_year=body.graduation_year)
    db.add(cohort)
    return _commit_new(db, cohort, user, "cohort.created", body.college_id)


@router.post("/semester-offerings", response_model=SemesterOfferingOut, status_code=201)
def create_semester_offering(body: SemesterOfferingCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_platform_admin(db, user)
    cohort = db.get(Cohort, body.cohort_id)
    if cohort is None:
        raise HTTPException(status_code=404, detail="Cohort not found")
    offering = SemesterOffering(cohort_id=body.cohort_id, semester=body.semester, academic_year=body.academic_year, is_active=body.is_active)
    db.add(offering)
    return _commit_new(db, offering, user, "semester_offering.created", cohort.college_id)


@router.post("/memberships", response_model=MembershipOut, status_code=201)
def create_membership(body: MembershipCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_platform_admin(db, user)
    target = db.get(User, body.user_id)
    cohort = db.get(Cohort, body.cohort_id)
    if target is None or cohort is None:
        raise HTTPException(status_code=404, detail="User or cohort not found")
    if target.college_id not in (None, cohort.college_id):
        raise HTTPException(status_code=409, detail="Account is already assigned to another college")
    existing = db.scalars(select(ClassMembership).where(ClassMembership.user_id == target.id)).first()
    if existing is not None and existing.is_active:
        raise HTTPException(status_code=409, detail="Account already has an active cohort membership")
    target.college_id = cohort.college_id
    if existing is not None:
        existing.cohort_id = cohort.id
        existing.role = body.role
        existing.is_active = True
        membership = existing
        action = "membership.reassigned"
    else:
        membership = ClassMembership(user_id=target.id, cohort_id=cohort.id, role=body.role, is_active=True)
        db.add(membership)
        action = "membership.created"
    return _commit_new(db, membership, user, action, cohort.college_id,
        resource_type="class_membership", event_data={"user_id": target.id, "email": target.email, "cohort_id": cohort.id, "role": body.role})


@router.post("/faculty-assignments", response_model=FacultyAssignmentOut, status_code=201)
def create_faculty_assignment(body: FacultyAssignmentCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_platform_admin(db, user)
    target = db.get(User, body.user_id)
    cohort = db.get(Cohort, body.cohort_id)
    subject = db.get(Subject, body.subject_id)
    if target is None or cohort is None or subject is None:
        raise HTTPException(status_code=404, detail="User, cohort or subject not found")
    if target.college_id not in (None, cohort.college_id):
        raise HTTPException(status_code=409, detail="Faculty account belongs to another college")
    if db.scalars(select(ClassMembership.id).where(ClassMembership.user_id == target.id, ClassMembership.is_active.is_(True))).first():
        raise HTTPException(status_code=409, detail="A class member cannot also be assigned as faculty; use a separate account")
    target.college_id = cohort.college_id
    assignment = db.scalars(select(FacultyAssignment).where(
        FacultyAssignment.user_id == target.id,
        FacultyAssignment.cohort_id == cohort.id,
        FacultyAssignment.subject_id == subject.id,
    )).first()
    if assignment is not None and assignment.is_active:
        raise HTTPException(status_code=409, detail="Faculty assignment already exists")
    if assignment is None:
        assignment = FacultyAssignment(user_id=target.id, cohort_id=cohort.id, subject_id=subject.id, is_active=True)
        db.add(assignment)
        action = "faculty_assignment.created"
    else:
        assignment.is_active = True
        action = "faculty_assignment.reactivated"
    return _commit_new(db, assignment, user, action, cohort.college_id,
        resource_type="faculty_assignment", event_data={"user_id": target.id, "email": target.email, "cohort_id": cohort.id, "subject_id": subject.id, "subject": subject.name})


@router.delete("/memberships/{membership_id}", status_code=204)
def deactivate_membership(membership_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_platform_admin(db, user)
    membership = db.get(ClassMembership, membership_id)
    if membership is None:
        raise HTTPException(status_code=404, detail="Membership not found")
    membership.is_active = False
    cohort = db.get(Cohort, membership.cohort_id)
    db.add(AuditEvent(actor_user_id=user.id, college_id=cohort.college_id if cohort else None, action="membership.deactivated", resource_type="class_membership", resource_id=str(membership.id), event_data={"user_id": membership.user_id, "cohort_id": membership.cohort_id}))
    db.commit()
    return Response(status_code=204)


@router.delete("/faculty-assignments/{assignment_id}", status_code=204)
def deactivate_faculty_assignment(assignment_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_platform_admin(db, user)
    assignment = db.get(FacultyAssignment, assignment_id)
    if assignment is None:
        raise HTTPException(status_code=404, detail="Faculty assignment not found")
    cohort = db.get(Cohort, assignment.cohort_id)
    assignment.is_active = False
    db.add(AuditEvent(actor_user_id=user.id, college_id=cohort.college_id if cohort else None, action="faculty_assignment.deactivated", resource_type="faculty_assignment", resource_id=str(assignment.id), event_data=None))
    db.commit()
    return Response(status_code=204)


@router.post("/invitations", response_model=InvitationCreated, status_code=201)
def create_invitation(body: InvitationCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_platform_admin(db, user)
    if current_registration_mode(db) == "approval_required" and not body.account_upgrade:
        raise HTTPException(status_code=403, detail="Direct invitations are disabled in approval-required mode. Approve a beta access request to issue an invitation.")
    email = str(body.email).strip().lower()
    existing = list(db.scalars(select(User).where(func.lower(User.email) == email).limit(2)))
    if body.account_upgrade:
        if len(existing) != 1 or existing[0].deactivated_at is not None or not existing[0].password_hash:
            raise HTTPException(status_code=409, detail="An active existing account with a local password is required for an upgrade invitation")
        if has_supabase_identity(db, existing[0].id):
            raise HTTPException(status_code=409, detail="This account already uses Supabase sign-in")
    elif existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    cohort = db.get(Cohort, body.cohort_id)
    if cohort is None:
        raise HTTPException(status_code=404, detail="Cohort not found")
    if body.subject_id is not None and db.get(Subject, body.subject_id) is None:
        raise HTTPException(status_code=404, detail="Subject not found")
    now = datetime.now(timezone.utc)
    # Revoke any previous unused invitation for this email and cohort.
    previous = db.scalars(select(OnboardingInvitation).where(
        OnboardingInvitation.email == email,
        OnboardingInvitation.used_at.is_(None), OnboardingInvitation.revoked_at.is_(None),
    )).all()
    for old in previous:
        old.revoked_at = now
    token = secrets.token_urlsafe(32)
    if body.account_upgrade:
        token = UPGRADE_INVITATION_PREFIX + token
    invitation = OnboardingInvitation(
        email=email, token_hash=hashlib.sha256(token.encode()).hexdigest(), role=body.role,
        cohort_id=cohort.id, subject_id=body.subject_id, created_by_user_id=user.id,
        expires_at=now + timedelta(days=body.expires_in_days),
    )
    db.add(invitation)
    try:
        db.flush()
        db.add(AuditEvent(actor_user_id=user.id, college_id=cohort.college_id, action="onboarding_invitation.created", resource_type="onboarding_invitation", resource_id=str(invitation.id), event_data={"email": email, "role": body.role, "cohort_id": cohort.id, "account_upgrade": body.account_upgrade}))
        db.commit()
        db.refresh(invitation)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not create invitation") from exc
    delivery = deliver_invitation_email(invitation, token)
    return InvitationCreated(id=invitation.id, email=invitation.email, role=invitation.role, cohort_id=invitation.cohort_id, subject_id=invitation.subject_id, expires_at=invitation.expires_at, invitation_token=token, account_upgrade=body.account_upgrade, delivery_status=delivery.status, delivery_note=delivery.note)


@router.get("/invitations", response_model=list[InvitationOut])
def list_invitations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_platform_admin(db, user)
    return db.scalars(select(OnboardingInvitation).order_by(OnboardingInvitation.created_at.desc(), OnboardingInvitation.id.desc()).limit(200)).all()


@router.post("/invitations/{invitation_id}/revoke", response_model=InvitationOut)
def revoke_invitation(invitation_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_platform_admin(db, user)
    invitation = db.get(OnboardingInvitation, invitation_id)
    if invitation is None:
        raise HTTPException(status_code=404, detail="Invitation not found")
    if invitation.used_at is not None:
        raise HTTPException(status_code=409, detail="A redeemed invitation cannot be revoked")
    if invitation.revoked_at is None:
        invitation.revoked_at = datetime.now(timezone.utc)
        cohort = db.get(Cohort, invitation.cohort_id)
        db.add(AuditEvent(actor_user_id=user.id, college_id=cohort.college_id if cohort else None, action="onboarding_invitation.revoked", resource_type="onboarding_invitation", resource_id=str(invitation.id), event_data=None))
        db.commit()
        db.refresh(invitation)
    return invitation


def _commit_new(db: Session, obj, actor: User, action: str | None, college_id: int | None = None, *, resource_type: str | None = None, event_data: dict | None = None):
    try:
        db.flush()
        if action:
            db.add(AuditEvent(actor_user_id=actor.id, college_id=college_id, action=action, resource_type=resource_type or obj.__tablename__, resource_id=str(obj.id), event_data=event_data))
        db.commit()
        db.refresh(obj)
        return obj
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Conflicting record or unique constraint violation") from exc
