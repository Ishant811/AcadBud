from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.services.authorization import is_platform_admin
from app.models import (
    Announcement, AuditEvent, ClassMembership, Cohort, FacultyAssignment,
    Notification, User,
)


class AnnouncementError(Exception):
    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail
        super().__init__(detail)


def accessible_cohort_ids(db: Session, user_id: int) -> set[int]:
    member_ids = set(db.scalars(select(ClassMembership.cohort_id).where(
        ClassMembership.user_id == user_id, ClassMembership.is_active.is_(True)
    )))
    faculty_ids = set(db.scalars(select(FacultyAssignment.cohort_id).where(
        FacultyAssignment.user_id == user_id, FacultyAssignment.is_active.is_(True)
    )))
    return member_ids | faculty_ids


def _can_publish_to_cohort(db: Session, user: User, cohort_id: int) -> bool:
    membership = db.scalars(select(ClassMembership).where(
        ClassMembership.user_id == user.id,
        ClassMembership.cohort_id == cohort_id,
        ClassMembership.is_active.is_(True),
        ClassMembership.role == "cr",
    )).first()
    if membership is not None:
        return True
    assignment = db.scalars(select(FacultyAssignment.id).where(
        FacultyAssignment.user_id == user.id,
        FacultyAssignment.cohort_id == cohort_id,
        FacultyAssignment.is_active.is_(True),
    )).first()
    return assignment is not None


def list_announcements(db: Session, user: User, requested_college_id: int | None = None) -> list[Announcement]:
    if is_platform_admin(db, user.id):
        college_id = requested_college_id or user.college_id
        if college_id is None:
            raise AnnouncementError(400, "Platform admins must specify college_id when they have no college membership")
    else:
        if user.college_id is None:
            raise AnnouncementError(403, "Account is not assigned to a college")
        if requested_college_id is not None and requested_college_id != user.college_id:
            raise AnnouncementError(403, "Cannot access another college's announcements")
        college_id = user.college_id

    cohort_ids = accessible_cohort_ids(db, user.id)
    query = select(Announcement).where(
        Announcement.college_id == college_id,
        Announcement.status == "published",
    )
    if cohort_ids:
        query = query.where(
            (Announcement.audience_scope == "college")
            | (Announcement.cohort_id.in_(cohort_ids))
        )
    else:
        query = query.where(Announcement.audience_scope == "college")
    return list(db.scalars(query.order_by(Announcement.created_at.desc(), Announcement.id.desc())).all())


def create_announcement(db: Session, user: User, payload: dict) -> Announcement:
    platform_admin = is_platform_admin(db, user.id)
    requested_college_id = payload.get("college_id")
    if platform_admin:
        college_id = requested_college_id or user.college_id
        if college_id is None:
            raise AnnouncementError(422, "college_id is required for platform admins without college membership")
    else:
        if user.college_id is None:
            raise AnnouncementError(403, "Account is not assigned to a college")
        if requested_college_id is not None and requested_college_id != user.college_id:
            raise AnnouncementError(403, "Cannot publish to another college")
        college_id = user.college_id
        if payload["audience_scope"] != "cohort":
            raise AnnouncementError(403, "Only platform admins may publish college-wide announcements")
        if not _can_publish_to_cohort(db, user, payload["cohort_id"]):
            raise AnnouncementError(403, "CR or faculty assignment for this cohort is required")

    cohort_id = payload.get("cohort_id")
    if cohort_id is not None:
        cohort = db.get(Cohort, cohort_id)
        if cohort is None:
            raise AnnouncementError(404, "Cohort not found")
        if cohort.college_id != college_id:
            raise AnnouncementError(403, "Cohort does not belong to the selected college")

    now = datetime.now(timezone.utc)
    announcement = Announcement(
        college_id=college_id,
        cohort_id=cohort_id,
        author_id=user.id,
        audience_scope=payload["audience_scope"],
        title=payload["title"].strip(),
        body=payload["body"].strip(),
        status="published",
        published_at=now,
    )
    db.add(announcement)
    db.flush()

    if cohort_id is not None:
        recipient_ids = set(db.scalars(select(ClassMembership.user_id).where(
            ClassMembership.cohort_id == cohort_id, ClassMembership.is_active.is_(True)
        )))
    else:
        recipient_ids = set(db.scalars(select(User.id).where(User.college_id == college_id)))
    recipient_ids.discard(user.id)
    for recipient_id in recipient_ids:
        db.add(Notification(
            user_id=recipient_id,
            title=announcement.title,
            body=announcement.body[:2000],
            entity_type="announcement",
            entity_id=announcement.id,
            channel="in_app",
            delivery_status="sent",
            idempotency_key=f"announcement:{announcement.id}:user:{recipient_id}",
            sent_at=now,
        ))
    db.add(AuditEvent(
        actor_user_id=user.id,
        college_id=college_id,
        action="announcement.published",
        resource_type="announcement",
        resource_id=str(announcement.id),
        event_data={"audience_scope": announcement.audience_scope, "cohort_id": cohort_id},
    ))
    db.commit()
    db.refresh(announcement)
    return announcement


def update_announcement(db: Session, user: User, announcement_id: int, changes: dict) -> Announcement:
    announcement = db.get(Announcement, announcement_id)
    if announcement is None:
        raise AnnouncementError(404, "Announcement not found")
    if not is_platform_admin(db, user.id):
        if user.college_id != announcement.college_id or announcement.author_id != user.id:
            raise AnnouncementError(403, "Only the author or a platform admin can edit this announcement")
        if announcement.cohort_id is None or not _can_publish_to_cohort(db, user, announcement.cohort_id):
            raise AnnouncementError(403, "No longer authorized to manage this cohort announcement")
    for key in ("title", "body"):
        if key in changes and changes[key] is not None:
            setattr(announcement, key, changes[key].strip())
    db.add(AuditEvent(
        actor_user_id=user.id, college_id=announcement.college_id,
        action="announcement.updated", resource_type="announcement",
        resource_id=str(announcement.id), event_data={"changed_fields": sorted(changes)},
    ))
    db.commit()
    db.refresh(announcement)
    return announcement


def withdraw_announcement(db: Session, user: User, announcement_id: int) -> None:
    announcement = db.get(Announcement, announcement_id)
    if announcement is None:
        raise AnnouncementError(404, "Announcement not found")
    if not is_platform_admin(db, user.id):
        if user.college_id != announcement.college_id or announcement.author_id != user.id:
            raise AnnouncementError(403, "Only the author or a platform admin can withdraw this announcement")
        if announcement.cohort_id is None or not _can_publish_to_cohort(db, user, announcement.cohort_id):
            raise AnnouncementError(403, "No longer authorized to manage this cohort announcement")
    announcement.status = "withdrawn"
    db.add(AuditEvent(
        actor_user_id=user.id, college_id=announcement.college_id,
        action="announcement.withdrawn", resource_type="announcement",
        resource_id=str(announcement.id), event_data=None,
    ))
    db.commit()
