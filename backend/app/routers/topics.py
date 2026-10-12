from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.constants import QUESTION_CATEGORIES, pattern_of
from app.core.database import get_db
from app.models import Question, Topic
from app.schemas.question import QuestionPublicOut

router = APIRouter(prefix="/topics", tags=["Topics"])


@router.get("/{topic_id}/questions", response_model=list[QuestionPublicOut])
def list_topic_questions(
    topic_id: int,
    category: str = Query("pyq", pattern=pattern_of(QUESTION_CATEGORIES)),
    college: str | None = None,
    db: Session = Depends(get_db),
):
    """Questions of a topic, newest first.

    category=pyq       official university papers (default)
    category=practice  college papers; add ?college=... to see one college only
    """
    if db.get(Topic, topic_id) is None:
        raise HTTPException(status_code=404, detail="Topic not found")
    query = select(Question).where(
        Question.topic_id == topic_id,
        Question.category == category,
    )
    if category == "practice" and college:
        query = query.where(Question.college == college)
    query = query.order_by(
        Question.exam_year.desc(), Question.exam_type, Question.question_no
    )
    return db.scalars(query).all()
