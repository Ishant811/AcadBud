import json
from collections import defaultdict
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import (
    PracticeAttempt,
    Question,
    QuizAttempt,
    QuizAttemptQuestion,
    RevisionSchedule,
    Subject,
    Topic,
    Unit,
    User,
)
from app.schemas.revision import RevisionReview
from app.services.catalogue_access import accessible_topic_ids, question_is_accessible, selected_college_name
from app.services.revision_engine import record_self_rating, utc_now

router = APIRouter(prefix="/revision", tags=["Smart Revision"])


def _parse_json_list(value):
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except json.JSONDecodeError:
            return None
    return value if isinstance(value, list) else None


def _utc(value):
    if value is None:
        return None
    from datetime import timezone
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _public_options(value):
    return [
        {"key": str(item.get("key", "")), "text": str(item.get("text", ""))}
        for item in (_parse_json_list(value) or [])
        if isinstance(item, dict) and item.get("key") and item.get("text")
    ] or None


def _safe_item(schedule, question, topic, unit, subject):
    options = _public_options(question.options)
    matrix = _parse_json_list(question.matrix_data)
    matrix = [[str(cell if cell is not None else "") for cell in row] for row in matrix] if matrix and all(isinstance(row, list) for row in matrix) else None
    due_at = _utc(schedule.due_at)
    now = utc_now()
    return {
        "schedule_id": schedule.id,
        "question_id": question.id,
        "topic_id": topic.id,
        "subject_id": subject.id,
        "subject_name": subject.name,
        "topic_name": topic.name,
        "unit_title": unit.title,
        "question_text": question.question_text,
        "question_no": question.question_no,
        "paper_code": question.paper_code,
        "exam_year": question.exam_year,
        "exam_type": question.exam_type,
        "marks": question.marks,
        "category": question.category,
        "question_type": question.question_type or "descriptive",
        "options": options,
        "matrix_data": matrix,
        "image_url": question.image_url,
        "due_at": due_at,
        "last_reviewed_at": _utc(schedule.last_reviewed_at),
        "interval_days": schedule.interval_days,
        "repetitions": schedule.repetitions,
        "review_count": schedule.review_count,
        "last_outcome": schedule.last_outcome,
        "is_due": due_at <= now,
        "due_in_days": max(0, (due_at.date() - now.date()).days),
    }


def _question_is_visible(question, public_ids, selected_ids, college_name):
    return question_is_accessible(question, public_ids, selected_ids, college_name)


def _topic_metrics(db: Session, user: User, visible_topic_ids: set[int], due_by_topic: dict[int, int]):
    now = utc_now()
    cutoff = now - timedelta(days=30)
    metrics = defaultdict(lambda: {
        "attempts": 0, "correct": 0, "incorrect": 0, "needs_review": 0,
        "unverified": 0, "unanswered": 0, "last_attempted_at": None,
    })

    if visible_topic_ids:
        practice_rows = db.execute(
            select(PracticeAttempt, Question.topic_id)
            .join(Question, Question.id == PracticeAttempt.question_id)
            .where(
                PracticeAttempt.user_id == user.id,
                PracticeAttempt.created_at >= cutoff,
                Question.topic_id.in_(visible_topic_ids),
            )
            .order_by(PracticeAttempt.created_at.desc(), PracticeAttempt.id.desc())
        ).all()
        for attempt, topic_id in practice_rows:
            item = metrics[topic_id]
            item["attempts"] += 1
            outcome = attempt.outcome if attempt.outcome in {"correct", "incorrect", "needs_review", "unverified", "unanswered"} else "unverified"
            item[outcome] += 1
            if item["last_attempted_at"] is None:
                item["last_attempted_at"] = _utc(attempt.created_at)

    quiz_rows = db.execute(
        select(QuizAttempt, QuizAttemptQuestion)
        .join(QuizAttemptQuestion, QuizAttemptQuestion.quiz_attempt_id == QuizAttempt.id)
        .where(
            QuizAttempt.user_id == user.id,
            QuizAttempt.status.in_(["submitted", "timed_out"]),
            QuizAttempt.submitted_at >= cutoff,
        )
        .order_by(QuizAttempt.submitted_at.desc(), QuizAttempt.id.desc())
    ).all()
    for attempt, response in quiz_rows:
        snapshot = response.question_snapshot or {}
        try:
            topic_id = int(snapshot.get("topic_id"))
        except (TypeError, ValueError):
            continue
        if topic_id not in visible_topic_ids:
            continue
        item = metrics[topic_id]
        item["attempts"] += 1
        outcome = response.outcome if response.outcome in {"correct", "incorrect", "needs_review", "unverified", "unanswered"} else "unverified"
        item[outcome] += 1
        submitted_at = _utc(attempt.submitted_at)
        if item["last_attempted_at"] is None or (submitted_at and submitted_at > item["last_attempted_at"]):
            item["last_attempted_at"] = submitted_at

    topic_rows = db.execute(
        select(Topic, Unit, Subject)
        .join(Unit, Topic.unit_id == Unit.id)
        .join(Subject, Unit.subject_id == Subject.id)
        .where(Topic.id.in_(set(metrics) | set(due_by_topic)))
    ).all() if (metrics or due_by_topic) else []
    topic_by_id = {topic.id: (topic, unit, subject) for topic, unit, subject in topic_rows}

    results = []
    for topic_id in set(metrics) | set(due_by_topic):
        if topic_id not in topic_by_id:
            continue
        topic, unit, subject = topic_by_id[topic_id]
        item = metrics[topic_id]
        gradable = item["correct"] + item["incorrect"]
        accuracy = round(item["correct"] * 100 / gradable) if gradable else None
        due_count = int(due_by_topic.get(topic_id, 0))
        last_attempted = item["last_attempted_at"]
        age_days = max(0, (now.date() - last_attempted.date()).days) if last_attempted else None

        if due_count:
            reason = f"{due_count} question{'s' if due_count != 1 else ''} due for revision"
            priority = "high" if due_count >= 3 else "medium"
        elif gradable >= 3 and accuracy is not None and accuracy < 70:
            reason = f"{accuracy}% accuracy across {gradable} gradable answers"
            priority = "high"
        elif item["needs_review"] + item["unverified"] + item["unanswered"] > 0 and gradable < 3:
            reason = "Some responses still need another look; there is not enough verified scoring data to estimate accuracy."
            priority = "medium"
        elif age_days is not None and age_days >= 7:
            reason = f"Last attempted {age_days} days ago"
            priority = "low"
        else:
            reason = "Keep this topic active with a short retrieval session"
            priority = "low"

        results.append({
            "topic_id": topic.id,
            "topic_name": topic.name,
            "unit_title": unit.title,
            "subject_id": subject.id,
            "subject_name": subject.name,
            "attempts_last_30_days": item["attempts"],
            "correct": item["correct"],
            "incorrect": item["incorrect"],
            "needs_review": item["needs_review"],
            "unverified": item["unverified"],
            "unanswered": item["unanswered"],
            "gradable_answers": gradable,
            "accuracy_percent": accuracy,
            "due_question_count": due_count,
            "last_attempted_at": last_attempted,
            "priority": priority,
            "reason": reason,
            "sample_size_sufficient": gradable >= 3,
        })

    priority_order = {"high": 0, "medium": 1, "low": 2}
    results.sort(key=lambda row: (priority_order[row["priority"]], -row["due_question_count"], row["accuracy_percent"] if row["accuracy_percent"] is not None else 101, row["topic_name"].casefold()))
    return results[:8]


@router.get("")
def revision_dashboard(
    limit: int = Query(40, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return due question schedules plus evidence-based topic recommendations."""
    public_ids, selected_ids = accessible_topic_ids(db, user)
    visible_topic_ids = public_ids | selected_ids
    if not visible_topic_ids:
        return {
            "status": "empty", "summary": {"due_count": 0, "upcoming_count": 0, "reviewed_last_7_days": 0},
            "due_items": [], "upcoming_items": [], "topic_recommendations": [],
            "method_note": "Recommendations appear after accessible practice or quiz attempts are recorded.",
        }

    rows = db.execute(
        select(RevisionSchedule, Question, Topic, Unit, Subject)
        .join(Question, Question.id == RevisionSchedule.question_id)
        .join(Topic, Topic.id == Question.topic_id)
        .join(Unit, Unit.id == Topic.unit_id)
        .join(Subject, Subject.id == Unit.subject_id)
        .where(RevisionSchedule.user_id == user.id, Topic.id.in_(visible_topic_ids))
        .order_by(RevisionSchedule.due_at, RevisionSchedule.id)
    ).all()
    college_name = selected_college_name(db, user)
    visible_rows = [row for row in rows if _question_is_visible(row[1], public_ids, selected_ids, college_name)]
    now = utc_now()
    due_rows = [row for row in visible_rows if (_utc(row[0].due_at) or now) <= now]
    upcoming_rows = [row for row in visible_rows if (_utc(row[0].due_at) or now) > now]
    due_by_topic = defaultdict(int)
    for schedule, question, topic, _, _ in due_rows:
        due_by_topic[topic.id] += 1

    cutoff = now - timedelta(days=7)
    reviewed_last_7_days = sum(1 for row in visible_rows if _utc(row[0].last_reviewed_at) and _utc(row[0].last_reviewed_at) >= cutoff)
    due_items = [_safe_item(*row) for row in due_rows[:limit]]
    upcoming_items = [_safe_item(*row) for row in upcoming_rows[:10]]
    recommendations = _topic_metrics(db, user, visible_topic_ids, due_by_topic)
    return {
        "status": "available" if visible_rows or recommendations else "empty",
        "summary": {
            "due_count": len(due_rows),
            "upcoming_count": len(upcoming_rows),
            "reviewed_last_7_days": reviewed_last_7_days,
        },
        "due_items": due_items,
        "upcoming_items": upcoming_items,
        "topic_recommendations": recommendations,
        "method_note": "Intervals adapt to recent verified practice/quiz outcomes and optional self-ratings. Topic accuracy is shown only with at least 3 gradable answers; other responses are not treated as correct or incorrect.",
    }


@router.post("/{question_id}/review")
def review_due_question(
    question_id: int,
    body: RevisionReview,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Move a reviewed question through the spaced interval schedule."""
    question = db.get(Question, question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="Question not found")
    public_ids, selected_ids = accessible_topic_ids(db, user)
    if not question_is_accessible(question, public_ids, selected_ids, selected_college_name(db, user)):
        raise HTTPException(status_code=404, detail="Question not found")

    schedule = db.scalars(select(RevisionSchedule).where(
        RevisionSchedule.user_id == user.id,
        RevisionSchedule.question_id == question.id,
    ).with_for_update()).first()
    if schedule is None:
        from app.services.revision_engine import record_outcome
        schedule = record_outcome(
            db, user_id=user.id, question_id=question.id,
            topic_id=question.topic_id, outcome="unverified",
        )
    record_self_rating(db, schedule=schedule, rating=body.rating)
    db.commit()
    db.refresh(schedule)
    return {
        "question_id": question.id,
        "due_at": _utc(schedule.due_at),
        "interval_days": schedule.interval_days,
        "repetitions": schedule.repetitions,
        "review_count": schedule.review_count,
        "last_outcome": schedule.last_outcome,
        "note": "Self-rating saved. This updates your revision interval; it does not validate an answer key.",
    }
