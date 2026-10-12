from datetime import datetime, timezone
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    AuditEvent, ClassMembership, Cohort, Deadline, DeadlineApproval,
    FacultyAssignment, Notification, Subject, User, DeadlineStatus,
)
from app.services.authorization import is_platform_admin


class DeadlineApprovalError(Exception):
    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail
        super().__init__(detail)


def _membership(db: Session, user_id: int, cohort_id: int):
    return db.scalars(select(ClassMembership).where(
        ClassMembership.user_id == user_id,
        ClassMembership.cohort_id == cohort_id,
        ClassMembership.is_active.is_(True),
    )).first()


def _faculty_can_review(db: Session, user_id: int, cohort_id: int, subject_id: int | None) -> bool:
    query = select(FacultyAssignment.id).where(
        FacultyAssignment.user_id == user_id,
        FacultyAssignment.cohort_id == cohort_id,
        FacultyAssignment.is_active.is_(True),
    )
    if subject_id is not None:
        query = query.where(FacultyAssignment.subject_id == subject_id)
    return db.scalars(query.limit(1)).first() is not None


def create_class_deadline(db: Session, user: User, payload: dict) -> Deadline:
    """Publish a class deadline directly for an assigned faculty member.

    CR submissions remain proposal-only; direct publishing is limited to faculty
    with an active assignment in the target cohort (and subject, when specified)
    or a platform admin.
    """
    cohort = db.get(Cohort, payload["cohort_id"])
    if cohort is None:
        raise DeadlineApprovalError(404, "Cohort not found")
    admin = is_platform_admin(db, user.id)
    subject_id = payload.get("subject_id")
    if subject_id is not None and db.get(Subject, subject_id) is None:
        raise DeadlineApprovalError(404, "Subject not found")

    if not admin:
        if user.college_id != cohort.college_id:
            raise DeadlineApprovalError(403, "Cannot publish a deadline for another college")
        assignment_query = select(FacultyAssignment.id).where(
            FacultyAssignment.user_id == user.id,
            FacultyAssignment.cohort_id == cohort.id,
            FacultyAssignment.is_active.is_(True),
        )
        if subject_id is not None:
            assignment_query = assignment_query.where(FacultyAssignment.subject_id == subject_id)
        if db.scalars(assignment_query.limit(1)).first() is None:
            raise DeadlineApprovalError(403, "Only faculty assigned to the selected cohort and subject can publish class deadlines")

    deadline = Deadline(
        type=payload["type"], title=payload["title"].strip(),
        subject_id=subject_id, due_date=payload["due_date"], source="faculty_class",
        notes=payload.get("notes"), owner_id=None, college_id=cohort.college_id,
        cohort_id=cohort.id, created_by_id=user.id, publication_status="published",
    )
    db.add(deadline)
    db.flush()
    db.add(AuditEvent(actor_user_id=user.id, college_id=cohort.college_id,
        action="deadline.published_directly", resource_type="deadline",
        resource_id=str(deadline.id),
        event_data={"cohort_id": cohort.id, "subject_id": subject_id, "source": "faculty_class"}))
    recipient_ids = set(db.scalars(select(ClassMembership.user_id).where(
        ClassMembership.cohort_id == cohort.id, ClassMembership.is_active.is_(True))))
    for recipient_id in recipient_ids:
        db.add(Notification(user_id=recipient_id, title="New official deadline",
            body=deadline.title, entity_type="deadline", entity_id=deadline.id,
            channel="in_app", delivery_status="sent",
            idempotency_key=f"deadline-published:{deadline.id}:user:{recipient_id}",
            sent_at=datetime.now(timezone.utc)))
    db.commit()
    db.refresh(deadline)
    return deadline


def create_proposal(db: Session, user: User, payload: dict) -> Deadline:
    cohort = db.get(Cohort, payload["cohort_id"])
    if cohort is None:
        raise DeadlineApprovalError(404, "Cohort not found")
    membership = _membership(db, user.id, cohort.id)
    if membership is None or membership.role != "cr":
        raise DeadlineApprovalError(403, "Only the CR of the selected cohort can propose official deadlines")
    if user.college_id != cohort.college_id:
        raise DeadlineApprovalError(403, "Cannot propose a deadline for another college")
    subject_id = payload.get("subject_id")
    if subject_id is None:
        raise DeadlineApprovalError(409, "Choose a subject so the proposal can be routed to its assigned faculty reviewer")
    if db.get(Subject, subject_id) is None:
        raise DeadlineApprovalError(404, "Subject not found")
    # Do not create proposals that cannot be reviewed by anyone. The review
    # queue and approval permission are both scoped to active cohort/subject
    # assignments, so validate that scope before creating the pending record.
    reviewer_query = select(FacultyAssignment.id).where(
        FacultyAssignment.cohort_id == cohort.id,
        FacultyAssignment.is_active.is_(True),
    )
    if subject_id is not None:
        reviewer_query = reviewer_query.where(FacultyAssignment.subject_id == subject_id)
    if db.scalars(reviewer_query.limit(1)).first() is None:
        raise DeadlineApprovalError(409, "No active faculty reviewer is assigned to this cohort and subject")
    deadline = Deadline(
        type=payload["type"], title=payload["title"].strip(), subject_id=subject_id,
        due_date=payload["due_date"], source="cr_proposal", notes=payload.get("notes"),
        owner_id=user.id, college_id=cohort.college_id, cohort_id=cohort.id,
        created_by_id=user.id, publication_status="pending_approval",
    )
    db.add(deadline)
    db.flush()
    db.add(AuditEvent(actor_user_id=user.id, college_id=cohort.college_id,
        action="deadline.proposed", resource_type="deadline", resource_id=str(deadline.id),
        event_data={"cohort_id": cohort.id, "subject_id": subject_id}))
    # Notify only faculty assigned to the target cohort and (if supplied) subject.
    faculty_query = select(FacultyAssignment.user_id).where(
        FacultyAssignment.cohort_id == cohort.id, FacultyAssignment.is_active.is_(True))
    if subject_id is not None:
        faculty_query = faculty_query.where(FacultyAssignment.subject_id == subject_id)
    faculty_ids = set(db.scalars(faculty_query))
    for faculty_id in faculty_ids:
        db.add(Notification(user_id=faculty_id, title="Deadline proposal awaiting review",
            body=deadline.title, entity_type="deadline", entity_id=deadline.id,
            channel="in_app", delivery_status="sent",
            idempotency_key=f"deadline-proposal:{deadline.id}:faculty:{faculty_id}",
            sent_at=datetime.now(timezone.utc)))
    db.commit()
    db.refresh(deadline)
    return deadline


def list_pending_for_reviewer(db: Session, user: User) -> list[Deadline]:
    if is_platform_admin(db, user.id):
        return list(db.scalars(select(Deadline).where(
            Deadline.publication_status == "pending_approval").order_by(Deadline.due_date, Deadline.id)))
    assignments = select(FacultyAssignment.cohort_id, FacultyAssignment.subject_id).where(
        FacultyAssignment.user_id == user.id, FacultyAssignment.is_active.is_(True))
    pairs = list(db.execute(assignments))
    if not pairs:
        return []
    clauses = []
    from sqlalchemy import and_, or_
    for cohort_id, subject_id in pairs:
        clauses.append(and_(Deadline.cohort_id == cohort_id,
            Deadline.subject_id == subject_id))
    return list(db.scalars(select(Deadline).where(
        Deadline.publication_status == "pending_approval", or_(*clauses)
    ).order_by(Deadline.due_date, Deadline.id)))


def decide_proposal(db: Session, user: User, deadline_id: int, decision: str, note: str | None) -> Deadline:
    deadline = db.get(Deadline, deadline_id)
    if deadline is None or deadline.source != "cr_proposal":
        raise DeadlineApprovalError(404, "Deadline proposal not found")
    if deadline.publication_status != "pending_approval":
        raise DeadlineApprovalError(409, "This proposal has already been reviewed")
    admin = is_platform_admin(db, user.id)
    if not admin and (deadline.cohort_id is None or deadline.subject_id is None or not _faculty_can_review(db, user.id, deadline.cohort_id, deadline.subject_id)):
        raise DeadlineApprovalError(403, "Only faculty assigned to the proposal's specific subject, or a platform admin, may review it")
    deadline.publication_status = "published" if decision == "approved" else "rejected"
    if decision == "approved":
        deadline.approved_by_id = user.id
        deadline.approved_at = datetime.now(timezone.utc)
    db.add(DeadlineApproval(deadline_id=deadline.id, approver_user_id=user.id, decision=decision, note=note))
    db.add(AuditEvent(actor_user_id=user.id, college_id=deadline.college_id,
        action=f"deadline.{decision}", resource_type="deadline", resource_id=str(deadline.id),
        event_data={"note": note}))
    if decision == "approved" and deadline.cohort_id is not None:
        recipient_ids = set(db.scalars(select(ClassMembership.user_id).where(
            ClassMembership.cohort_id == deadline.cohort_id,
            ClassMembership.is_active.is_(True))))
        for recipient_id in recipient_ids:
            db.add(Notification(user_id=recipient_id, title="New official deadline",
                body=deadline.title, entity_type="deadline", entity_id=deadline.id,
                channel="in_app", delivery_status="sent",
                idempotency_key=f"deadline-published:{deadline.id}:user:{recipient_id}",
                sent_at=datetime.now(timezone.utc)))
    db.commit()
    db.refresh(deadline)
    return deadline


def list_published_for_user(db: Session, user: User) -> list[Deadline]:
    """Return published deadlines for the user's actual scope.

    Students and CRs see their cohort's deadlines. Faculty see only deadlines
    explicitly associated with a subject they are assigned to; general cohort
    deadlines (subject_id=None) are not added to a faculty member's subject list.
    Platform admins do not receive a global deadline feed through this endpoint.
    """
    from sqlalchemy import and_, or_

    memberships = list(db.scalars(select(ClassMembership).where(
        ClassMembership.user_id == user.id, ClassMembership.is_active.is_(True))))
    assignments = list(db.scalars(select(FacultyAssignment).where(
        FacultyAssignment.user_id == user.id, FacultyAssignment.is_active.is_(True))))
    scopes = []
    for membership in memberships:
        scopes.append(Deadline.cohort_id == membership.cohort_id)
    for assignment in assignments:
        scopes.append(and_(
            Deadline.cohort_id == assignment.cohort_id,
            Deadline.subject_id == assignment.subject_id,
        ))
    if not scopes:
        return []
    deadlines = list(db.scalars(select(Deadline).where(
        Deadline.publication_status == "published", or_(*scopes),
        Deadline.college_id == user.college_id,
    ).order_by(Deadline.due_date, Deadline.id)))
    deadline_ids = [deadline.id for deadline in deadlines]
    done_ids = set()
    if deadline_ids:
        done_ids = set(db.scalars(select(DeadlineStatus.deadline_id).where(
            DeadlineStatus.user_id == user.id,
            DeadlineStatus.deadline_id.in_(deadline_ids),
            DeadlineStatus.done.is_(True),
        )))
    return [{
        "id": deadline.id,
        "type": deadline.type,
        "title": deadline.title,
        "subject_id": deadline.subject_id,
        "due_date": deadline.due_date,
        "notes": deadline.notes,
        "cohort_id": deadline.cohort_id,
        "college_id": deadline.college_id,
        "created_by_id": deadline.created_by_id,
        "publication_status": deadline.publication_status,
        "approved_by_id": deadline.approved_by_id,
        "approved_at": deadline.approved_at,
        "done": deadline.id in done_ids,
    } for deadline in deadlines]
