from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.constants import DEADLINE_TYPES, pattern_of
from app.core.database import get_db
from app.models.audit_event import AuditEvent
from app.core.deps import get_current_user, is_platform_admin
from app.models import ClassMembership, Deadline, DeadlineStatus, Subject, User
from app.schemas.deadline_approval import ClassDeadlineCreate, ClassDeadlineOut, DeadlineDecision, DeadlineProposalCreate, DeadlineProposalOut
from app.services.deadline_approvals import (
    DeadlineApprovalError, create_class_deadline, create_proposal, decide_proposal,
    list_pending_for_reviewer, list_published_for_user,
)
from app.schemas.deadline import DeadlineCreate, DeadlineDone, DeadlineOut, DeadlineUpdate
from app.services.catalogue_access import subject_is_accessible_for_user
from app.services.deadlines import (
    can_modify,
    get_visible_deadline,
    list_deadlines,
    with_done,
)

router = APIRouter(prefix="/deadlines", tags=["Deadlines"])


def _get_visible_or_404(db: Session, deadline_id: int, user: User) -> Deadline:
    deadline = get_visible_deadline(db, deadline_id, user.id)
    if deadline is None:
        raise HTTPException(status_code=404, detail="Deadline not found")
    return deadline


def _check_subject(db: Session, subject_id: int | None, user: User) -> None:
    if subject_id is None:
        return
    if db.get(Subject, subject_id) is None or not subject_is_accessible_for_user(db, user, subject_id):
        raise HTTPException(status_code=404, detail="Subject not found in your authorized academic context")


@router.get("", response_model=list[DeadlineOut])
def list_my_deadlines(
    type: str | None = Query(None, pattern=pattern_of(DEADLINE_TYPES)),
    subject_id: int | None = None,
    upcoming: bool = False,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Shared deadlines plus your own, soonest first. ?upcoming=true hides past ones."""
    return list_deadlines(
        db, user.id, type=type, subject_id=subject_id, upcoming_only=upcoming
    )


@router.post("", response_model=DeadlineOut, status_code=201)
def create_deadline(
    body: DeadlineCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if body.shared and not is_platform_admin(db, user.id):
        raise HTTPException(status_code=403, detail="Only platform admins can create legacy shared deadlines")
    _check_subject(db, body.subject_id, user)
    deadline = Deadline(
        type=body.type,
        title=body.title,
        subject_id=body.subject_id,
        due_date=body.due_date,
        source="team" if body.shared else "user",
        notes=body.notes,
        owner_id=None if body.shared else user.id,
    )
    db.add(deadline)
    if body.shared:
        db.flush()
        db.add(AuditEvent(actor_user_id=user.id, action="deadline.shared_created", resource_type="deadline", resource_id=str(deadline.id), event_data={"title": deadline.title, "due_date": deadline.due_date.isoformat()}))
    db.commit()
    db.refresh(deadline)
    return with_done(db, [deadline], user.id)[0]


@router.post("/class", response_model=ClassDeadlineOut, status_code=201)
def publish_class_deadline(
    body: ClassDeadlineCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Publish an official class deadline directly as assigned faculty or admin."""
    try:
        return create_class_deadline(db, user, body.model_dump())
    except DeadlineApprovalError as error:
        raise HTTPException(status_code=error.status_code, detail=error.detail)


@router.post("/proposals", response_model=DeadlineProposalOut, status_code=201)
def propose_official_deadline(
    body: DeadlineProposalCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """A CR submits an official deadline for faculty review; it is not published yet."""
    try:
        return create_proposal(db, user, body.model_dump())
    except DeadlineApprovalError as error:
        raise HTTPException(status_code=error.status_code, detail=error.detail)


@router.get("/proposals/pending", response_model=list[DeadlineProposalOut])
def pending_deadline_proposals(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Only proposals in a faculty member's assigned scope (or platform admin view)."""
    return list_pending_for_reviewer(db, user)


@router.post("/proposals/{deadline_id}/decision", response_model=DeadlineProposalOut)
def review_deadline_proposal(
    deadline_id: int,
    body: DeadlineDecision,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return decide_proposal(db, user, deadline_id, body.decision, body.note)
    except DeadlineApprovalError as error:
        raise HTTPException(status_code=error.status_code, detail=error.detail)


@router.get("/class", response_model=list[ClassDeadlineOut])
def list_published_class_deadlines(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Official published deadlines scoped to the user's active class membership."""
    return list_published_for_user(db, user)


@router.put("/class/{deadline_id}/done", response_model=DeadlineOut)
def set_class_deadline_done(
    deadline_id: int,
    body: DeadlineDone,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deadline = db.get(Deadline, deadline_id)
    if deadline is None or deadline.publication_status != "published" or deadline.cohort_id is None:
        raise HTTPException(status_code=404, detail="Published class deadline not found")
    membership = db.scalars(select(ClassMembership).where(
        ClassMembership.user_id == user.id,
        ClassMembership.cohort_id == deadline.cohort_id,
        ClassMembership.is_active.is_(True),
    )).first()
    faculty_assignment = None
    if membership is None and deadline.subject_id is not None:
        from app.models import FacultyAssignment
        faculty_assignment = db.scalars(select(FacultyAssignment).where(
            FacultyAssignment.user_id == user.id,
            FacultyAssignment.cohort_id == deadline.cohort_id,
            FacultyAssignment.subject_id == deadline.subject_id,
            FacultyAssignment.is_active.is_(True),
        )).first()
    if (membership is None and faculty_assignment is None) or user.college_id != deadline.college_id:
        raise HTTPException(status_code=404, detail="Published class deadline not found")
    status = db.scalars(select(DeadlineStatus).where(
        DeadlineStatus.deadline_id == deadline.id,
        DeadlineStatus.user_id == user.id,
    )).first()
    if status is None:
        db.add(DeadlineStatus(deadline_id=deadline.id, user_id=user.id, done=body.done))
    else:
        status.done = body.done
    db.commit()
    return with_done(db, [deadline], user.id)[0]


@router.patch("/{deadline_id}", response_model=DeadlineOut)
def update_deadline(
    deadline_id: int,
    body: DeadlineUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deadline = _get_visible_or_404(db, deadline_id, user)
    if not can_modify(deadline, user, db):
        raise HTTPException(status_code=403, detail="Cannot edit a shared deadline")
    changes = body.model_dump(exclude_unset=True)
    # type, title and due_date cannot be empty; subject_id and notes can be cleared
    changes = {k: v for k, v in changes.items() if v is not None or k in ("subject_id", "notes")}
    _check_subject(db, changes.get("subject_id"), user)
    for key, value in changes.items():
        setattr(deadline, key, value)
    if deadline.owner_id is None:
        db.add(AuditEvent(actor_user_id=user.id, college_id=deadline.college_id, action="deadline.updated", resource_type="deadline", resource_id=str(deadline.id), event_data={"fields": sorted(changes)}))
    db.commit()
    db.refresh(deadline)
    return with_done(db, [deadline], user.id)[0]


@router.put("/{deadline_id}/done", response_model=DeadlineOut)
def set_deadline_done(
    deadline_id: int,
    body: DeadlineDone,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tick or untick a deadline for yourself. Works on shared and personal ones."""
    deadline = _get_visible_or_404(db, deadline_id, user)
    status = db.scalars(
        select(DeadlineStatus).where(
            DeadlineStatus.deadline_id == deadline.id,
            DeadlineStatus.user_id == user.id,
        )
    ).first()
    if status is None:
        db.add(DeadlineStatus(deadline_id=deadline.id, user_id=user.id, done=body.done))
    else:
        status.done = body.done
    db.commit()
    return with_done(db, [deadline], user.id)[0]


@router.delete("/{deadline_id}", status_code=204)
def delete_deadline(
    deadline_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deadline = _get_visible_or_404(db, deadline_id, user)
    if not can_modify(deadline, user, db):
        raise HTTPException(status_code=403, detail="Cannot delete a shared deadline")
    db.execute(delete(DeadlineStatus).where(DeadlineStatus.deadline_id == deadline.id))
    if deadline.owner_id is None:
        db.add(AuditEvent(actor_user_id=user.id, college_id=deadline.college_id, action="deadline.deleted", resource_type="deadline", resource_id=str(deadline.id), event_data={"title": deadline.title}))
    db.delete(deadline)
    db.commit()
    return Response(status_code=204)
