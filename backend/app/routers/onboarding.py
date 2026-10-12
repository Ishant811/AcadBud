from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_admin
from app.models import (
    AuditEvent,
    ClassMembership,
    Cohort,
    CohortAccessRequest,
    College,
    Notification,
    SemesterOffering,
    StudentStudyProfile,
    University,
    User,
)
from app.schemas.admin_scopes import UniversityCreate, UniversityOut
from app.schemas.student_onboarding import (
    CohortAccessDecisionIn,
    StudentStudyProfileIn,
    StudentStudyProfileOut,
)

router = APIRouter(tags=["Student onboarding"])
admin_router = APIRouter(prefix="/admin", tags=["College administration"])


def _profile_payload(db: Session, user_id: int) -> dict:
    profile = db.get(StudentStudyProfile, user_id)
    if profile is None:
        return {
            "university_id": None, "university_name": None,
            "college_id": None, "college_name": None,
            "cohort_id": None, "branch": None, "admission_year": None,
            "semester": None, "access_request_status": None,
            "setup_complete": False,
        }
    university = db.get(University, profile.university_id) if profile.university_id else None
    college = db.get(College, profile.college_id) if profile.college_id else None
    cohort = db.get(Cohort, profile.cohort_id) if profile.cohort_id else None
    request = db.scalars(
        select(CohortAccessRequest)
        .where(CohortAccessRequest.user_id == user_id)
        .order_by(CohortAccessRequest.created_at.desc(), CohortAccessRequest.id.desc())
    ).first()
    return {
        "university_id": profile.university_id,
        "university_name": university.name if university else None,
        "college_id": profile.college_id,
        "college_name": college.name if college else None,
        "cohort_id": profile.cohort_id,
        "branch": cohort.branch if cohort else None,
        "admission_year": cohort.admission_year if cohort else None,
        "semester": profile.semester,
        "access_request_status": request.status if request else None,
        "setup_complete": profile.setup_complete,
    }


@router.get("/catalog/universities")
def list_public_universities(
    search: str = Query("", max_length=100), db: Session = Depends(get_db)
):
    query = select(University).order_by(University.name)
    if search.strip():
        query = query.where(University.name.ilike(f"%{search.strip()}%"))
    return [
        {"id": item.id, "name": item.name, "slug": item.slug, "country": item.country}
        for item in db.scalars(query.limit(100))
    ]


@admin_router.post("/universities", response_model=UniversityOut, status_code=201)
def create_university(
    body: UniversityCreate,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    university = University(name=body.name.strip(), slug=body.slug, country=body.country)
    db.add(university)
    db.add(AuditEvent(actor_user_id=user.id, action="university.created", resource_type="university", event_data={"slug": body.slug}))
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="University slug already exists") from exc
    db.refresh(university)
    return university


@router.get("/catalog/colleges")
def list_public_colleges(
    university_id: int | None = Query(None, ge=1),
    search: str = Query("", max_length=100),
    db: Session = Depends(get_db),
):
    query = select(College).order_by(College.name)
    if university_id is not None:
        query = query.where(College.university_id == university_id)
    if search.strip():
        query = query.where(College.name.ilike(f"%{search.strip()}%"))
    return [
        {"id": item.id, "name": item.name, "slug": item.slug, "university_id": item.university_id}
        for item in db.scalars(query.limit(100))
    ]


@router.get("/catalog/cohorts")
def list_public_cohorts(
    college_id: int = Query(ge=1), db: Session = Depends(get_db)
):
    if db.get(College, college_id) is None:
        raise HTTPException(status_code=404, detail="College not found")
    cohorts = db.scalars(
        select(Cohort).where(Cohort.college_id == college_id)
        .order_by(Cohort.admission_year.desc(), Cohort.branch)
    ).all()
    result = []
    for cohort in cohorts:
        semesters = db.scalars(
            select(SemesterOffering).where(
                SemesterOffering.cohort_id == cohort.id,
                SemesterOffering.is_active.is_(True),
            ).order_by(SemesterOffering.semester)
        ).all()
        result.append({
            "id": cohort.id,
            "college_id": cohort.college_id,
            "branch": cohort.branch,
            "admission_year": cohort.admission_year,
            "graduation_year": cohort.graduation_year,
            "active_semesters": [
                {"semester": item.semester, "academic_year": item.academic_year}
                for item in semesters
            ],
        })
    return result


@router.get("/me/study-profile", response_model=StudentStudyProfileOut)
def get_study_profile(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    return _profile_payload(db, user.id)


@router.put("/me/study-profile", response_model=StudentStudyProfileOut)
def save_study_profile(
    body: StudentStudyProfileIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    university = db.get(University, body.university_id) if body.university_id else None
    if body.university_id and university is None:
        raise HTTPException(status_code=404, detail="University not found")
    college = db.get(College, body.college_id) if body.college_id else None
    if body.college_id and college is None:
        raise HTTPException(status_code=404, detail="College not found")
    cohort = db.get(Cohort, body.cohort_id) if body.cohort_id else None
    if body.cohort_id and cohort is None:
        raise HTTPException(status_code=404, detail="Cohort not found")
    if cohort and (college is None or cohort.college_id != college.id):
        raise HTTPException(status_code=422, detail="The selected cohort does not belong to this college")
    if college and university and college.university_id not in (None, university.id):
        raise HTTPException(status_code=422, detail="The selected college does not belong to this university")
    if body.semester is not None:
        if cohort is None:
            raise HTTPException(status_code=422, detail="Select a cohort before selecting a semester")
        offering = db.scalars(select(SemesterOffering).where(
            SemesterOffering.cohort_id == cohort.id,
            SemesterOffering.semester == body.semester,
            SemesterOffering.is_active.is_(True),
        )).first()
        if offering is None:
            raise HTTPException(status_code=422, detail="That semester is not currently offered for the selected cohort")

    membership = db.scalars(select(ClassMembership).where(
        ClassMembership.user_id == user.id,
        ClassMembership.is_active.is_(True),
    )).first()
    if membership and cohort and membership.cohort_id != cohort.id:
        raise HTTPException(status_code=409, detail="Your approved class membership cannot be changed from onboarding")

    profile = db.get(StudentStudyProfile, user.id)
    if profile and profile.cohort_id != body.cohort_id:
        pending_requests = db.scalars(select(CohortAccessRequest).where(
            CohortAccessRequest.user_id == user.id,
            CohortAccessRequest.status == "pending",
        )).all()
        for pending in pending_requests:
            pending.status = "withdrawn"
            pending.reviewed_at = datetime.now(timezone.utc)
            pending.review_note = "Student changed their selected cohort."
    if profile is None:
        profile = StudentStudyProfile(user_id=user.id)
        db.add(profile)
    profile.university_id = body.university_id
    profile.college_id = body.college_id
    profile.cohort_id = body.cohort_id
    profile.semester = body.semester
    profile.setup_complete = body.setup_complete
    db.commit()
    return _profile_payload(db, user.id)


@router.post("/me/cohort-access-request", status_code=201)
def request_cohort_access(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    profile = db.get(StudentStudyProfile, user.id)
    if profile is None or profile.cohort_id is None:
        raise HTTPException(status_code=409, detail="Select a college and cohort before requesting class access")
    membership = db.scalars(select(ClassMembership).where(
        ClassMembership.user_id == user.id,
        ClassMembership.cohort_id == profile.cohort_id,
        ClassMembership.is_active.is_(True),
    )).first()
    if membership:
        raise HTTPException(status_code=409, detail="You already have access to this class")
    pending = db.scalars(select(CohortAccessRequest).where(
        CohortAccessRequest.user_id == user.id,
        CohortAccessRequest.status == "pending",
    )).first()
    if pending:
        if pending.cohort_id != profile.cohort_id:
            raise HTTPException(status_code=409, detail="You already have a pending request for another cohort")
        return {"id": pending.id, "status": pending.status, "cohort_id": pending.cohort_id}
    request = CohortAccessRequest(user_id=user.id, cohort_id=profile.cohort_id)
    db.add(request)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        pending = db.scalars(select(CohortAccessRequest).where(
            CohortAccessRequest.user_id == user.id,
            CohortAccessRequest.status == "pending",
        )).first()
        if pending and pending.cohort_id == profile.cohort_id:
            return {"id": pending.id, "status": pending.status, "cohort_id": pending.cohort_id}
        raise HTTPException(status_code=409, detail="A class access request is already pending") from exc
    db.refresh(request)
    return {"id": request.id, "status": request.status, "cohort_id": request.cohort_id}


@admin_router.get("/cohort-access-requests")
def list_cohort_access_requests(
    status: str = Query("pending", pattern="^(pending|approved|rejected|withdrawn|all)$"),
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = select(CohortAccessRequest).order_by(CohortAccessRequest.created_at.desc())
    if status != "all":
        query = query.where(CohortAccessRequest.status == status)
    rows = db.scalars(query.limit(200)).all()
    result = []
    for row in rows:
        target = db.get(User, row.user_id)
        cohort = db.get(Cohort, row.cohort_id)
        college = db.get(College, cohort.college_id) if cohort else None
        result.append({
            "id": row.id, "user_id": row.user_id,
            "email": target.email if target else None,
            "cohort_id": row.cohort_id,
            "branch": cohort.branch if cohort else None,
            "admission_year": cohort.admission_year if cohort else None,
            "college_name": college.name if college else None,
            "status": row.status, "created_at": row.created_at,
            "reviewed_at": row.reviewed_at, "review_note": row.review_note,
        })
    return result


@admin_router.post("/cohort-access-requests/{request_id}/decision")
def decide_cohort_access_request(
    request_id: int,
    body: CohortAccessDecisionIn,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    decision = body.decision
    request = db.get(CohortAccessRequest, request_id)
    if request is None:
        raise HTTPException(status_code=404, detail="Access request not found")
    if request.status != "pending":
        raise HTTPException(status_code=409, detail="This access request has already been reviewed")
    cohort = db.get(Cohort, request.cohort_id)
    target = db.get(User, request.user_id)
    if cohort is None or target is None:
        raise HTTPException(status_code=404, detail="Requested user or cohort no longer exists")
    now = datetime.now(timezone.utc)
    if decision == "approved":
        existing = db.scalars(select(ClassMembership).where(
            ClassMembership.user_id == target.id,
        )).first()
        if existing and existing.is_active and existing.cohort_id != cohort.id:
            raise HTTPException(status_code=409, detail="Student already has an active membership in another cohort")
        if existing is None:
            db.add(ClassMembership(user_id=target.id, cohort_id=cohort.id, role="student", is_active=True))
        else:
            same_cohort = existing.cohort_id == cohort.id
            existing.cohort_id = cohort.id
            if not same_cohort:
                existing.role = "student"
            existing.is_active = True
        target.college_id = cohort.college_id
    request.status = decision
    request.reviewed_at = now
    request.reviewed_by_user_id = user.id
    request.review_note = body.note
    db.add(Notification(
        user_id=target.id,
        title="Class access request " + ("approved" if decision == "approved" else "reviewed"),
        body=("You now have class workspace access." if decision == "approved" else "Your class workspace access request was declined. You can continue using public learning resources."),
        entity_type="cohort_access_request",
        entity_id=request.id,
        channel="in_app",
        delivery_status="queued",
        idempotency_key=f"cohort-access-request:{request.id}:{decision}",
    ))
    db.add(AuditEvent(
        actor_user_id=user.id,
        college_id=cohort.college_id,
        action=f"cohort_access_request.{decision}",
        resource_type="cohort_access_request",
        resource_id=str(request.id),
        event_data={"user_id": target.id, "cohort_id": cohort.id},
    ))
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Could not save this access decision") from exc
    return {"id": request.id, "status": request.status, "cohort_id": cohort.id}
