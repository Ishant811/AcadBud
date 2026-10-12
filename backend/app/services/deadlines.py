"""Shared logic for deadlines: who can see one, who can change one, and "done" ticks."""
from datetime import date

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.models import Deadline, DeadlineStatus, PlatformAdmin, User


def visible_to(user_id: int):
    """Legacy shared and personal deadlines, excluding cohort-scoped deadlines.

    Official cohort deadlines are served by the class-deadline query so they can
    carry per-user completion state and are not returned twice by the legacy list.
    Pending/rejected CR proposals must never appear in the regular deadline list.
    """
    legacy_shared = and_(
        Deadline.owner_id.is_(None),
        Deadline.cohort_id.is_(None),
        Deadline.source.in_(("team", "shared", "datesheet")),
    )
    personal = and_(Deadline.owner_id == user_id, Deadline.source == "user")
    return or_(legacy_shared, personal)


def can_modify(deadline: Deadline, user: User, db: Session | None = None) -> bool:
    """Owners change personal deadlines; explicit platform admins change legacy shared ones."""
    if deadline.owner_id is None:
        return db is not None and db.get(PlatformAdmin, user.id) is not None
    return deadline.owner_id == user.id


def get_visible_deadline(db: Session, deadline_id: int, user_id: int) -> Deadline | None:
    return db.scalars(
        select(Deadline).where(Deadline.id == deadline_id, visible_to(user_id))
    ).first()


def with_done(db: Session, deadlines: list[Deadline], user_id: int) -> list[dict]:
    """Turn deadlines into dicts that also carry this user's own "done" tick.

    One query gets the ticks for all deadlines, instead of one query each.
    """
    ids = [d.id for d in deadlines]
    done_ids: set[int] = set()
    if ids:
        done_ids = set(
            db.scalars(
                select(DeadlineStatus.deadline_id).where(
                    DeadlineStatus.user_id == user_id,
                    DeadlineStatus.deadline_id.in_(ids),
                    DeadlineStatus.done.is_(True),
                )
            )
        )
    return [
        {
            "id": d.id,
            "type": d.type,
            "title": d.title,
            "subject_id": d.subject_id,
            "due_date": d.due_date,
            "source": d.source,
            "notes": d.notes,
            "owner_id": d.owner_id,
            "done": d.id in done_ids,
        }
        for d in deadlines
    ]


def list_deadlines(
    db: Session,
    user_id: int,
    type: str | None = None,
    subject_id: int | None = None,
    upcoming_only: bool = False,
    hide_done: bool = False,
    limit: int | None = None,
    today: date | None = None,
) -> list[dict]:
    query = select(Deadline).where(visible_to(user_id)).order_by(Deadline.due_date, Deadline.id)
    if type is not None:
        query = query.where(Deadline.type == type)
    if subject_id is not None:
        query = query.where(Deadline.subject_id == subject_id)
    if upcoming_only:
        query = query.where(Deadline.due_date >= (today or date.today()))

    items = with_done(db, list(db.scalars(query).all()), user_id)
    if hide_done:
        items = [item for item in items if not item["done"]]
    if limit is not None:
        items = items[:limit]
    return items
