from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import Bookmark, Progress, Question, StudyPlanItem, Subject, Topic, Unit, User
from app.schemas.learning_tools import (
    BookmarkCreate, BookmarkOut, StudyPlanCreate, StudyPlanGenerate,
    StudyPlanGenerateOut, StudyPlanOut, StudyPlanUpdate,
)

router = APIRouter(tags=["Bookmarks and study plan"])


def _bookmark_dict(bookmark: Bookmark, question: Question, topic: Topic, unit: Unit, subject: Subject):
    return {
        "id": bookmark.id,
        "question_id": question.id,
        "created_at": bookmark.created_at,
        "question_text": question.question_text,
        "exam_year": question.exam_year,
        "exam_type": question.exam_type,
        "category": question.category,
        "subject_name": subject.name,
        "topic_name": topic.name,
    }


@router.get("/bookmarks", response_model=list[BookmarkOut])
def list_bookmarks(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.execute(
        select(Bookmark, Question, Topic, Unit, Subject)
        .join(Question, Bookmark.question_id == Question.id)
        .join(Topic, Question.topic_id == Topic.id)
        .join(Unit, Topic.unit_id == Unit.id)
        .join(Subject, Unit.subject_id == Subject.id)
        .where(Bookmark.user_id == user.id)
        .order_by(Bookmark.created_at.desc(), Bookmark.id.desc())
    ).all()
    return [_bookmark_dict(*row) for row in rows]


@router.post("/bookmarks", response_model=BookmarkOut, status_code=201)
def add_bookmark(body: BookmarkCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    question = db.get(Question, body.question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="Question not found")
    existing = db.scalars(select(Bookmark).where(
        Bookmark.user_id == user.id, Bookmark.question_id == question.id)).first()
    if existing is not None:
        raise HTTPException(status_code=409, detail="Question is already bookmarked")
    bookmark = Bookmark(user_id=user.id, question_id=question.id)
    db.add(bookmark)
    try:
        db.flush()
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Question is already bookmarked") from exc
    db.refresh(bookmark)
    topic = db.get(Topic, question.topic_id)
    unit = db.get(Unit, topic.unit_id)
    subject = db.get(Subject, unit.subject_id)
    return _bookmark_dict(bookmark, question, topic, unit, subject)


@router.delete("/bookmarks/{bookmark_id}", status_code=204)
def remove_bookmark(bookmark_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    bookmark = db.get(Bookmark, bookmark_id)
    if bookmark is None or bookmark.user_id != user.id:
        raise HTTPException(status_code=404, detail="Bookmark not found")
    db.delete(bookmark)
    db.commit()
    return Response(status_code=204)


@router.get("/study-plan", response_model=list[StudyPlanOut])
def list_study_plan(
    start_date: date | None = None,
    end_date: date | None = None,
    status: str | None = Query(None, pattern=r"^(planned|completed|skipped)$"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if start_date and end_date and end_date < start_date:
        raise HTTPException(status_code=422, detail="end_date cannot precede start_date")
    query = select(StudyPlanItem).where(StudyPlanItem.user_id == user.id)
    if start_date:
        query = query.where(StudyPlanItem.scheduled_for >= start_date)
    if end_date:
        query = query.where(StudyPlanItem.scheduled_for <= end_date)
    if status:
        query = query.where(StudyPlanItem.status == status)
    return db.scalars(query.order_by(StudyPlanItem.scheduled_for, StudyPlanItem.priority, StudyPlanItem.id)).all()


@router.post("/study-plan", response_model=StudyPlanOut, status_code=201)
def create_study_plan_item(body: StudyPlanCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.topic_id is not None and db.get(Topic, body.topic_id) is None:
        raise HTTPException(status_code=404, detail="Topic not found")
    item = StudyPlanItem(user_id=user.id, **body.model_dump())
    if item.status == "completed":
        item.completed_at = datetime.now(timezone.utc)
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.patch("/study-plan/{item_id}", response_model=StudyPlanOut)
def update_study_plan_item(item_id: int, body: StudyPlanUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = db.get(StudyPlanItem, item_id)
    if item is None or item.user_id != user.id:
        raise HTTPException(status_code=404, detail="Study-plan item not found")
    changes = body.model_dump(exclude_unset=True)
    if "topic_id" in changes and changes["topic_id"] is not None and db.get(Topic, changes["topic_id"]) is None:
        raise HTTPException(status_code=404, detail="Topic not found")
    for key, value in changes.items():
        setattr(item, key, value)
    if changes.get("status") == "completed":
        item.completed_at = item.completed_at or datetime.now(timezone.utc)
    elif changes.get("status") in ("planned", "skipped"):
        item.completed_at = None
    db.commit()
    db.refresh(item)
    return item


@router.delete("/study-plan/{item_id}", status_code=204)
def delete_study_plan_item(item_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = db.get(StudyPlanItem, item_id)
    if item is None or item.user_id != user.id:
        raise HTTPException(status_code=404, detail="Study-plan item not found")
    db.delete(item)
    db.commit()
    return Response(status_code=204)


@router.post("/study-plan/generate", response_model=StudyPlanGenerateOut)
def generate_study_plan(body: StudyPlanGenerate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.end_date < body.start_date:
        raise HTTPException(status_code=422, detail="end_date cannot precede start_date")
    days = (body.end_date - body.start_date).days + 1
    if days > 90:
        raise HTTPException(status_code=422, detail="Generate a plan for 90 days or fewer")
    topics = list(db.scalars(select(Topic).join(Unit, Topic.unit_id == Unit.id).join(Subject, Unit.subject_id == Subject.id).order_by(Subject.id, Unit.number, Topic.id)))
    if not topics:
        return {"created_count": 0, "items": [], "note": "No syllabus topics are available yet."}
    done_topic_ids = set(db.scalars(select(Progress.topic_id).where(Progress.user_id == user.id, Progress.done.is_(True))))
    existing_topic_ids = set(db.scalars(select(StudyPlanItem.topic_id).where(
        StudyPlanItem.user_id == user.id, StudyPlanItem.topic_id.is_not(None),
        StudyPlanItem.scheduled_for >= body.start_date, StudyPlanItem.scheduled_for <= body.end_date,
        StudyPlanItem.status == "planned")))
    # Match the official frequency service's paper identity. Multiple sets/codes
    # from the same year and exam type are separate papers; college practice
    # questions must never influence generated-plan priority.
    questions = list(db.scalars(select(Question).where(Question.category == "pyq")))
    papers_by_topic: dict[int, set[tuple[int, str, str | None]]] = {}
    for question in questions:
        papers_by_topic.setdefault(question.topic_id, set()).add(
            (question.exam_year, question.exam_type, question.paper_code)
        )
    eligible = [topic for topic in topics if topic.id not in done_topic_ids and topic.id not in existing_topic_ids]
    eligible.sort(key=lambda topic: (-len(papers_by_topic.get(topic.id, set())), topic.id))
    capacity = days * body.items_per_day
    selected = eligible[:capacity]
    created = []
    for index, topic in enumerate(selected):
        day = body.start_date + timedelta(days=index // body.items_per_day)
        paper_count = len(papers_by_topic.get(topic.id, set()))
        priority = 1 if paper_count >= 3 else 2 if paper_count else 3
        item = StudyPlanItem(user_id=user.id, topic_id=topic.id,
            title=f"Study: {topic.name}", scheduled_for=day,
            status="planned", priority=priority,
            notes=f"Prioritized using {paper_count} distinct official PYQ paper(s)." if paper_count else "No official PYQ frequency data yet; scheduled as a syllabus topic.")
        db.add(item)
        created.append(item)
    db.commit()
    for item in created:
        db.refresh(item)
    note = "Plan generated from incomplete syllabus topics and official PYQ frequency; it is a heuristic, not an AI-generated recommendation."
    if not created:
        note = "No eligible topics remain for this date range. Check your progress and existing plan."
    return {"created_count": len(created), "items": created, "note": note}
