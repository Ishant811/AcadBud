"""Everything the home screen needs in one go: progress per subject + next deadlines."""
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Progress, Subject, Topic, Unit
from app.services.deadlines import list_deadlines


def _percent(done: int, total: int) -> int:
    return round(done / total * 100) if total else 0


def build_dashboard(db: Session, user_id: int, today: date | None = None) -> dict:
    # How many topics each subject has (subjects with no syllabus yet show 0)
    totals = db.execute(
        select(Subject.id, Subject.code, Subject.name, Subject.type, func.count(Topic.id))
        .select_from(Subject)
        .outerjoin(Unit, Unit.subject_id == Subject.id)
        .outerjoin(Topic, Topic.unit_id == Unit.id)
        .group_by(Subject.id)
        .order_by(Subject.id)
    ).all()

    # How many of those this user has ticked off, per subject
    done_rows = db.execute(
        select(Unit.subject_id, func.count(Progress.id))
        .select_from(Progress)
        .join(Topic, Progress.topic_id == Topic.id)
        .join(Unit, Topic.unit_id == Unit.id)
        .where(Progress.user_id == user_id, Progress.done.is_(True))
        .group_by(Unit.subject_id)
    ).all()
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
