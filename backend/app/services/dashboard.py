"""Everything the home screen needs in one go: progress per subject + next deadlines."""
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Progress, Subject, Topic, Unit
from app.services.deadlines import list_deadlines


def _percent(done: int, total: int) -> int:
    return round(done / total * 100) if total else 0


def build_dashboard(
    db: Session, user_id: int, today: date | None = None,
    topic_ids: set[int] | None = None,
) -> dict:
    # `None` preserves legacy service behavior for internal callers/tests. The
    # HTTP route always passes the user's selected published-syllabus scope.
    if topic_ids is not None and not topic_ids:
        return {
            "overall_percent": None,
            "progress_available": False,
            "subjects": [],
            "next_deadlines": list_deadlines(
                db, user_id, upcoming_only=True, hide_done=True, limit=5, today=today,
            ),
        }

    totals_query = (
        select(Subject.id, Subject.code, Subject.name, Subject.type, func.count(Topic.id))
        .select_from(Subject)
        .join(Unit, Unit.subject_id == Subject.id)
        .join(Topic, Topic.unit_id == Unit.id)
    )
    if topic_ids is not None:
        totals_query = totals_query.where(Topic.id.in_(topic_ids))
    totals = db.execute(
        totals_query.group_by(Subject.id).order_by(Subject.id)
    ).all()

    # How many of those this user has ticked off, per subject
    done_query = (
        select(Unit.subject_id, func.count(Progress.id))
        .select_from(Progress)
        .join(Topic, Progress.topic_id == Topic.id)
        .join(Unit, Topic.unit_id == Unit.id)
        .where(Progress.user_id == user_id, Progress.done.is_(True))
    )
    if topic_ids is not None:
        done_query = done_query.where(Topic.id.in_(topic_ids))
    done_rows = db.execute(done_query.group_by(Unit.subject_id)).all()
    done_by_subject = {subject_id: count for subject_id, count in done_rows}

    subjects = []
    for subject_id, code, name, kind, total in totals:
        done = done_by_subject.get(subject_id, 0)
        subjects.append(
            {
                "subject_id": subject_id,
                "code": code,
                "name": name,
                "type": kind,
                "topics_total": total,
                "topics_done": done,
                "percent": _percent(done, total),
            }
        )

    all_total = sum(s["topics_total"] for s in subjects)
    all_done = sum(s["topics_done"] for s in subjects)

    return {
        "overall_percent": _percent(all_done, all_total),
        "progress_available": True if topic_ids is not None else bool(all_total),
        "subjects": subjects,
        "next_deadlines": list_deadlines(
            db,
            user_id,
            upcoming_only=True,
            hide_done=True,
            limit=5,
            today=today,
        ),
    }
