from fastapi import APIRouter, Depends, Query, Request
from app.services.rate_limiter import RateLimitRule, enforce_rate_limits
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_optional_current_user
from app.models import Question, Subject, Topic, Unit
from app.schemas.question import QuestionPublicOut
from app.models import User
from app.services.catalogue_access import accessible_subject_ids, accessible_topic_ids, selected_college_name

router = APIRouter(prefix="/search", tags=["Search"])


@router.get("")
def search_catalogue(
    q: str = Query(..., min_length=2, max_length=100),
    category: str = Query("pyq", pattern="^(pyq|practice)$"),
    limit: int = Query(8, ge=1, le=20),
    user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
    request: Request = None,
):
    """Search public academic catalogue content without exposing answer keys."""
    if request is not None:
        enforce_rate_limits(db, request, action="catalogue_search", rules=(RateLimitRule(scope="ip", limit=120, window_seconds=60),))
    if not isinstance(user, User):
        user = None  # Direct-call tests and internal callers default to anonymous scope.
    term = q.strip()
    if len(term) < 2:
        return {"subjects": [], "topics": [], "questions": []}
    pattern = f"%{term}%"
    public_ids, selected_ids = accessible_topic_ids(db, user)
    allowed_topic_ids = public_ids | selected_ids
    allowed_subject_ids = accessible_subject_ids(db, user)
    if not allowed_topic_ids or not allowed_subject_ids:
        return {"subjects": [], "topics": [], "questions": []}

    subjects = db.scalars(
        select(Subject).where(Subject.id.in_(allowed_subject_ids), or_(Subject.code.ilike(pattern), Subject.name.ilike(pattern)))
        .order_by(Subject.code).limit(limit)
    ).all()

    topic_rows = db.execute(
        select(Topic, Unit, Subject)
        .join(Unit, Topic.unit_id == Unit.id)
        .join(Subject, Unit.subject_id == Subject.id)
        .where(Topic.id.in_(allowed_topic_ids), or_(Topic.name.ilike(pattern), Topic.code.ilike(pattern), Unit.title.ilike(pattern), Subject.code.ilike(pattern), Subject.name.ilike(pattern)))
        .order_by(Subject.code, Unit.number, Topic.code).limit(limit)
    ).all()

    question_query = (
        select(Question, Topic, Unit, Subject)
        .join(Topic, Question.topic_id == Topic.id)
        .join(Unit, Topic.unit_id == Unit.id)
        .join(Subject, Unit.subject_id == Subject.id)
        .where(Question.category == category, Topic.id.in_(allowed_topic_ids))
        .where(or_(Question.topic_id.in_(selected_ids), (Question.topic_id.in_(public_ids) & Question.is_public.is_(True))))
        .where(or_(
            Question.question_text.ilike(pattern), Question.question_no.ilike(pattern),
            Question.paper_code.ilike(pattern), Question.exam_type.ilike(pattern),
            Topic.name.ilike(pattern), Topic.code.ilike(pattern),
            Subject.code.ilike(pattern), Subject.name.ilike(pattern),
        ))
        .order_by(Question.exam_year.desc(), Question.id.desc()).limit(limit)
    )
    if category == "practice" and selected_ids:
        college_name = selected_college_name(db, user)
        if college_name:
            question_query = question_query.where(or_(Question.is_public.is_(True), Question.college == college_name))
        else:
            question_query = question_query.where(Question.is_public.is_(True))
    question_rows = db.execute(question_query).all()

    questions = []
    for question, topic, unit, subject in question_rows:
        public = QuestionPublicOut.model_validate(question).model_dump()
        # Options exposed to students must never contain correctness flags.
        if public.get("options"):
            public["options"] = [{"key": option["key"], "text": option["text"]} for option in public["options"]]
        questions.append({**public, "topic_name": topic.name, "topic_code": topic.code, "unit_title": unit.title, "subject_id": subject.id, "subject_name": subject.name, "subject_code": subject.code})

    return {
        "subjects": [{"id": subject.id, "code": subject.code, "name": subject.name, "type": subject.type} for subject in subjects],
        "topics": [{"id": topic.id, "name": topic.name, "code": topic.code, "unit_id": unit.id, "unit_title": unit.title, "subject_id": subject.id, "subject_name": subject.name, "subject_code": subject.code} for topic, unit, subject in topic_rows],
        "questions": questions,
    }
