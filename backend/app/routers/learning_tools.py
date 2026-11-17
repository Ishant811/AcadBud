import json
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import Bookmark, PracticeAttempt, Progress, Question, StudyPlanItem, Subject, Topic, Unit, User
from app.services.catalogue_access import selected_student_topic_ids, accessible_topic_ids, question_is_accessible, require_selected_student_topic, selected_college_name
from app.services.revision_engine import record_outcome
from app.schemas.learning_tools import (
    BookmarkCreate, BookmarkOut, StudyPlanCreate, StudyPlanGenerate,
    StudyPlanGenerateOut, StudyPlanOut, StudyPlanUpdate,
    PracticeAttemptCreate, PracticeAttemptOut, PracticeAttemptListOut, PracticeAttemptSummaryOut,
)

router = APIRouter(tags=["Bookmarks and study plan"])


def _structured_list(value):
    """Normalize structured JSON fields without making malformed legacy data fatal."""
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except json.JSONDecodeError:
            return None
    return value if isinstance(value, list) else None


def _bookmark_dict(bookmark: Bookmark, question: Question, topic: Topic, unit: Unit, subject: Subject):
    # Bookmarks are a student-facing read path: expose the question content needed
    # to revisit a saved item, but never its answer text or correctness flags.
    raw_options = _structured_list(question.options)
    public_options = [
        {"key": str(option.get("key", "")), "text": str(option.get("text", ""))}
        for option in raw_options or []
        if isinstance(option, dict) and option.get("key") and option.get("text")
    ]
    raw_matrix = _structured_list(question.matrix_data)
    public_matrix = (
        [[str(cell if cell is not None else "") for cell in row] for row in raw_matrix]
        if raw_matrix and all(isinstance(row, list) for row in raw_matrix)
        else None
    )
    return {
        "id": bookmark.id,
        "question_id": question.id,
        "topic_id": topic.id,
        "subject_id": subject.id,
        "created_at": bookmark.created_at,
        "question_text": question.question_text,
        "question_no": question.question_no,
        "paper_code": question.paper_code,
        "marks": question.marks,
        "question_type": question.question_type or "descriptive",
        "options": public_options or None,
        "matrix_data": public_matrix,
        "image_url": question.image_url,
        "exam_year": question.exam_year,
        "exam_type": question.exam_type,
        "category": question.category,
        "subject_name": subject.name,
        "topic_name": topic.name,
    }


@router.get("/bookmarks", response_model=list[BookmarkOut])
def list_bookmarks(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    public_ids, selected_ids = accessible_topic_ids(db, user)
    visible_topic_ids = public_ids | selected_ids
    if not visible_topic_ids:
        return []
    from sqlalchemy import or_
    visibility = or_(Question.topic_id.in_(selected_ids), (Question.topic_id.in_(public_ids) & Question.is_public.is_(True)))
    college_name = selected_college_name(db, user)
    if selected_ids and college_name:
        visibility = or_(
            (Question.topic_id.in_(selected_ids) & ((Question.category != "practice") | (Question.college == college_name) | Question.is_public.is_(True))),
            (Question.topic_id.in_(public_ids) & Question.is_public.is_(True)),
        )
    elif selected_ids:
        visibility = or_((Question.topic_id.in_(selected_ids) & (Question.category != "practice")), (Question.topic_id.in_(public_ids) & Question.is_public.is_(True)))
    rows = db.execute(
        select(Bookmark, Question, Topic, Unit, Subject)
        .join(Question, Bookmark.question_id == Question.id)
        .join(Topic, Question.topic_id == Topic.id)
        .join(Unit, Topic.unit_id == Unit.id)
        .join(Subject, Unit.subject_id == Subject.id)
        .where(Bookmark.user_id == user.id, Question.topic_id.in_(visible_topic_ids), visibility)
        .order_by(Bookmark.created_at.desc(), Bookmark.id.desc())
    ).all()
    items = [_bookmark_dict(*row) for row in rows]
    question_ids = [item["question_id"] for item in items]
    if question_ids:
        attempts = list(db.scalars(
            select(PracticeAttempt)
            .where(PracticeAttempt.user_id == user.id, PracticeAttempt.question_id.in_(question_ids))
            .order_by(PracticeAttempt.created_at.desc(), PracticeAttempt.id.desc())
        ))
        counts = {}
        latest = {}
        for attempt in attempts:
            question_key = attempt.question_id
            counts[question_key] = counts.get(question_key, 0) + 1
            latest.setdefault(question_key, attempt)
        for item in items:
            item["attempt_count"] = counts.get(item["question_id"], 0)
            last = latest.get(item["question_id"])
            item["last_attempt_outcome"] = last.outcome if last else None
            item["last_attempted_at"] = last.created_at if last else None
    return items


@router.post("/bookmarks", response_model=BookmarkOut, status_code=201)
def add_bookmark(body: BookmarkCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    question = db.get(Question, body.question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="Question not found")
    public_ids, selected_ids = accessible_topic_ids(db, user)
    if not question_is_accessible(question, public_ids, selected_ids, selected_college_name(db, user)):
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
    eligible_topic_ids = selected_student_topic_ids(db, user)
    query = select(StudyPlanItem).where(StudyPlanItem.user_id == user.id)
    query = query.where((StudyPlanItem.topic_id.is_(None)) | (StudyPlanItem.topic_id.in_(eligible_topic_ids))) if eligible_topic_ids else query.where(StudyPlanItem.topic_id.is_(None))
    if start_date:
        query = query.where(StudyPlanItem.scheduled_for >= start_date)
    if end_date:
        query = query.where(StudyPlanItem.scheduled_for <= end_date)
    if status:
        query = query.where(StudyPlanItem.status == status)
    return db.scalars(query.order_by(StudyPlanItem.scheduled_for, StudyPlanItem.priority, StudyPlanItem.id)).all()


@router.post("/study-plan", response_model=StudyPlanOut, status_code=201)
def create_study_plan_item(body: StudyPlanCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.topic_id is not None:
        require_selected_student_topic(db, user, body.topic_id)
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
    eligible_topic_ids = selected_student_topic_ids(db, user)
    if item.topic_id is not None and item.topic_id not in eligible_topic_ids:
        raise HTTPException(status_code=404, detail="Study-plan item not found")
    changes = body.model_dump(exclude_unset=True)
    if "topic_id" in changes and changes["topic_id"] is not None:
        require_selected_student_topic(db, user, changes["topic_id"])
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
    eligible_topic_ids = selected_student_topic_ids(db, user)
    if not eligible_topic_ids:
        return {"created_count": 0, "items": [], "note": "Select an active published syllabus before generating a study plan."}
    topic_query = select(Topic).join(Unit, Topic.unit_id == Unit.id).join(Subject, Unit.subject_id == Subject.id).where(Topic.id.in_(eligible_topic_ids))
    if body.subject_ids:
        available_subject_ids = set(db.scalars(select(Subject.id).join(Unit, Unit.subject_id == Subject.id).join(Topic, Topic.unit_id == Unit.id).where(Topic.id.in_(eligible_topic_ids))))
        if not set(body.subject_ids).issubset(available_subject_ids):
            raise HTTPException(status_code=404, detail="One or more selected subjects are unavailable")
        topic_query = topic_query.where(Subject.id.in_(body.subject_ids))
    topic_rows = db.execute(topic_query.with_only_columns(Topic, Subject.id).order_by(Subject.id, Unit.number, Topic.id)).all()
    topics = [topic for topic, _subject_id in topic_rows]
    subject_id_by_topic = {topic.id: subject_id for topic, subject_id in topic_rows}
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
    topics_by_subject: dict[int, list[Topic]] = {}
    for topic in eligible:
        topics_by_subject.setdefault(subject_id_by_topic[topic.id], []).append(topic)
    balanced_eligible = []
    while any(topics_by_subject.values()):
        for subject_id in sorted(topics_by_subject):
            if topics_by_subject[subject_id]:
                balanced_eligible.append(topics_by_subject[subject_id].pop(0))
    capacity = days * body.items_per_day
    selected = balanced_eligible[:capacity]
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
    note = "Plan generated from incomplete topics, balanced across selected subjects, and prioritized by official PYQ frequency; each topic is an estimated 30-minute study block."
    if not created:
        note = "No eligible topics remain for this date range. Check your progress and existing plan."
    return {"created_count": len(created), "items": created, "note": note}


def _practice_visibility(db: Session, user: User):
    """Return exactly the student-facing question scope used by bookmarks."""
    public_ids, selected_ids = accessible_topic_ids(db, user)
    visible_topic_ids = public_ids | selected_ids
    if not visible_topic_ids:
        return visible_topic_ids, None
    visibility = or_(
        Question.topic_id.in_(selected_ids),
        (Question.topic_id.in_(public_ids) & Question.is_public.is_(True)),
    )
    college_name = selected_college_name(db, user)
    if selected_ids and college_name:
        visibility = or_(
            (Question.topic_id.in_(selected_ids) & ((Question.category != "practice") | (Question.college == college_name) | Question.is_public.is_(True))),
            (Question.topic_id.in_(public_ids) & Question.is_public.is_(True)),
        )
    elif selected_ids:
        visibility = or_(
            (Question.topic_id.in_(selected_ids) & (Question.category != "practice")),
            (Question.topic_id.in_(public_ids) & Question.is_public.is_(True)),
        )
    return visible_topic_ids, visibility


def _practice_rows_query(user: User, db: Session, visible_topic_ids, visibility):
    return (
        select(PracticeAttempt, Question, Topic, Unit, Subject)
        .join(Question, PracticeAttempt.question_id == Question.id)
        .join(Topic, Question.topic_id == Topic.id)
        .join(Unit, Topic.unit_id == Unit.id)
        .join(Subject, Unit.subject_id == Subject.id)
        .where(
            PracticeAttempt.user_id == user.id,
            Question.topic_id.in_(visible_topic_ids),
            visibility,
        )
    )


def _practice_attempt_dict(attempt, question, topic, unit, subject):
    return {
        "id": attempt.id,
        "question_id": question.id,
        "topic_id": topic.id,
        "subject_id": subject.id,
        "subject_name": subject.name,
        "topic_name": topic.name,
        "question_text": question.question_text,
        "question_no": question.question_no,
        "paper_code": question.paper_code,
        "exam_year": question.exam_year,
        "exam_type": question.exam_type,
        "marks": question.marks,
        "question_type": question.question_type or "descriptive",
        "category": question.category,
        "selected_option_keys": attempt.selected_option_keys,
        "submitted_answer": attempt.submitted_answer,
        "outcome": attempt.outcome,
        "answer_was_verified": bool(attempt.answer_was_verified),
        "created_at": attempt.created_at,
        "attempt_count": 1,
    }


@router.post("/practice-attempts", response_model=PracticeAttemptOut, status_code=201)
def record_practice_attempt(
    body: PracticeAttemptCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Record one submitted attempt and grade only against verified choice keys."""
    question = db.get(Question, body.question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="Question not found")
    public_ids, selected_ids = accessible_topic_ids(db, user)
    if not question_is_accessible(question, public_ids, selected_ids, selected_college_name(db, user)):
        raise HTTPException(status_code=404, detail="Question not found")

    question_type = question.question_type or "descriptive"
    options = _structured_list(question.options)
    selected_keys = [str(key).strip().casefold() for key in (body.selected_option_keys or [])]
    submitted_answer = body.submitted_answer
    is_choice = question_type in {"single_choice", "multiple_choice"}
    raw_option_keys = {
        str(option.get("key", "")).strip().casefold()
        for option in (options or [])
        if isinstance(option, dict) and str(option.get("key", "")).strip()
    }
    answer_was_verified = False
    if selected_keys:
        if submitted_answer or not raw_option_keys:
            raise HTTPException(status_code=422, detail="Selected option keys are not valid for this question")
        if any(key not in raw_option_keys for key in selected_keys):
            raise HTTPException(status_code=422, detail="One or more selected options do not belong to this question")
        # Legacy/malformed records that contain choices but declare a different
        # type remain attemptable, but are never auto-graded.
        correct_keys = {
            str(option.get("key", "")).strip().casefold()
            for option in (options or [])
            if isinstance(option, dict) and option.get("is_correct") is True and option.get("key") is not None
        }
        answer_was_verified = bool(is_choice and question.answer_verified and correct_keys)
        if answer_was_verified:
            if question_type == "single_choice" and len(selected_keys) != 1:
                outcome = "incorrect"
            else:
                outcome = "correct" if set(selected_keys) == correct_keys else "incorrect"
        else:
            outcome = "needs_review" if question.answer_verified or question.solution_verified else "unverified"
    else:
        if is_choice:
            raise HTTPException(status_code=422, detail="Select one or more options for this question")
        if not submitted_answer:
            raise HTTPException(status_code=422, detail="Enter a written response for this question")
        # Descriptive, numerical and matrix responses are never auto-graded.
        # A verified reference means the student can compare it manually.
        outcome = "needs_review" if question.answer_verified or question.solution_verified else "unverified"
        selected_keys = []

    attempt = PracticeAttempt(
        user_id=user.id,
        question_id=question.id,
        topic_id=question.topic_id,
        selected_option_keys=selected_keys or None,
        submitted_answer=submitted_answer if not is_choice else None,
        outcome=outcome,
        answer_was_verified=answer_was_verified,
    )
    db.add(attempt)
    record_outcome(
        db,
        user_id=user.id,
        question_id=question.id,
        topic_id=question.topic_id,
        outcome=outcome,
    )
    db.commit()
    db.refresh(attempt)
    row = db.execute(
        select(PracticeAttempt, Question, Topic, Unit, Subject)
        .join(Question, PracticeAttempt.question_id == Question.id)
        .join(Topic, Question.topic_id == Topic.id)
        .join(Unit, Topic.unit_id == Unit.id)
        .join(Subject, Unit.subject_id == Subject.id)
        .where(PracticeAttempt.id == attempt.id, PracticeAttempt.user_id == user.id)
    ).one()
    result = _practice_attempt_dict(*row)
    result["attempt_count"] = int(db.scalar(
        select(func.count(PracticeAttempt.id)).where(
            PracticeAttempt.user_id == user.id,
            PracticeAttempt.question_id == question.id,
        )
    ) or 1)
    return result


@router.get("/practice-attempts", response_model=PracticeAttemptListOut)
def list_practice_attempts(
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0, le=1_000_000),
    subject_id: int | None = Query(None, ge=1),
    topic_id: int | None = Query(None, ge=1),
    category: str | None = Query(None, pattern=r"^(pyq|practice)$"),
    outcome: str | None = Query(None, pattern=r"^(correct|incorrect|needs_review|unverified)$"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    visible_topic_ids, visibility = _practice_visibility(db, user)
    if not visible_topic_ids or visibility is None:
        return {"items": [], "total": 0, "limit": limit, "offset": offset}
    filters = [
        PracticeAttempt.user_id == user.id,
        Question.topic_id.in_(visible_topic_ids),
        visibility,
    ]
    if subject_id is not None:
        filters.append(Subject.id == subject_id)
    if topic_id is not None:
        filters.append(Topic.id == topic_id)
    if category is not None:
        filters.append(Question.category == category)
    if outcome is not None:
        filters.append(PracticeAttempt.outcome == outcome)
    total = db.scalar(
        select(func.count(PracticeAttempt.id))
        .select_from(PracticeAttempt)
        .join(Question, PracticeAttempt.question_id == Question.id)
        .join(Topic, Question.topic_id == Topic.id)
        .join(Unit, Topic.unit_id == Unit.id)
        .join(Subject, Unit.subject_id == Subject.id)
        .where(*filters)
    ) or 0
    rows = db.execute(
        _practice_rows_query(user, db, visible_topic_ids, visibility)
        .where(*([Subject.id == subject_id] if subject_id is not None else []))
        .where(*([Topic.id == topic_id] if topic_id is not None else []))
        .where(*([Question.category == category] if category is not None else []))
        .where(*([PracticeAttempt.outcome == outcome] if outcome is not None else []))
        .order_by(PracticeAttempt.created_at.desc(), PracticeAttempt.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    items = [_practice_attempt_dict(*row) for row in rows]
    question_ids = {item["question_id"] for item in items}
    if question_ids:
        counts = dict(db.execute(
            select(PracticeAttempt.question_id, func.count(PracticeAttempt.id))
            .where(PracticeAttempt.user_id == user.id, PracticeAttempt.question_id.in_(question_ids))
            .group_by(PracticeAttempt.question_id)
        ).all())
        for item in items:
            item["attempt_count"] = int(counts.get(item["question_id"], 1))
    return {
        "items": items,
        "total": int(total),
        "limit": limit,
        "offset": offset,
    }


@router.get("/practice-attempts/summary", response_model=PracticeAttemptSummaryOut)
def summarize_practice_attempts(
    days: int = Query(14, ge=7, le=30),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    visible_topic_ids, visibility = _practice_visibility(db, user)
    today = datetime.now(timezone.utc).date()
    start_day = today - timedelta(days=days - 1)
    if not visible_topic_ids or visibility is None:
        return {
            "status": "empty", "total_attempts": 0, "attempts_last_30_days": 0,
            "unique_questions": 0, "correct": 0, "incorrect": 0, "needs_review": 0,
            "unverified": 0, "active_days": 0, "last_attempt_at": None,
            "daily_activity": [{"day": (start_day + timedelta(days=i)).isoformat(), "count": 0} for i in range(days)],
            "subjects": [],
        }
    rows = db.execute(
        select(
            PracticeAttempt.outcome,
            PracticeAttempt.created_at,
            PracticeAttempt.question_id,
            Subject.id,
            Subject.name,
        )
        .select_from(PracticeAttempt)
        .join(Question, PracticeAttempt.question_id == Question.id)
        .join(Topic, Question.topic_id == Topic.id)
        .join(Unit, Topic.unit_id == Unit.id)
        .join(Subject, Unit.subject_id == Subject.id)
        .where(
            PracticeAttempt.user_id == user.id,
            Question.topic_id.in_(visible_topic_ids),
            visibility,
        )
        .order_by(PracticeAttempt.created_at.desc(), PracticeAttempt.id.desc())
    ).all()
    if not rows:
        return {
            "status": "empty", "total_attempts": 0, "attempts_last_30_days": 0,
            "unique_questions": 0, "correct": 0, "incorrect": 0, "needs_review": 0,
            "unverified": 0, "active_days": 0, "last_attempt_at": None,
            "daily_activity": [{"day": (start_day + timedelta(days=i)).isoformat(), "count": 0} for i in range(days)],
            "subjects": [],
        }
    total = len(rows)
    correct = sum(1 for row in rows if row.outcome == "correct")
    incorrect = sum(1 for row in rows if row.outcome == "incorrect")
    needs_review = sum(1 for row in rows if row.outcome == "needs_review")
    unverified = sum(1 for row in rows if row.outcome == "unverified")
    last_30 = today - timedelta(days=29)
    attempts_last_30_days = 0
    days_seen = set()
    unique_questions = set()
    daily_counts = {}
    by_subject = {}
    for outcome_value, created_at, question_id, subject_id, subject_name in rows:
        created_day = created_at.date() if created_at else today
        if created_day >= last_30:
            attempts_last_30_days += 1
        days_seen.add(created_day)
        unique_questions.add(question_id)
        if start_day <= created_day <= today:
            key = created_day.isoformat()
            daily_counts[key] = daily_counts.get(key, 0) + 1
        entry = by_subject.setdefault(subject_id, {
            "subject_id": subject_id, "subject_name": subject_name, "attempts": 0,
            "correct": 0, "incorrect": 0, "needs_review": 0, "unverified": 0,
        })
        entry["attempts"] += 1
        entry[outcome_value] += 1
    subjects = []
    for item in by_subject.values():
        graded = item["correct"] + item["incorrect"]
        subjects.append({
            **item,
            "accuracy_percent": round(item["correct"] / graded * 100) if graded else None,
        })
    subjects.sort(key=lambda item: (-item["attempts"], item["subject_name"].casefold()))
    daily_activity = [
        {"day": (start_day + timedelta(days=i)).isoformat(), "count": daily_counts.get((start_day + timedelta(days=i)).isoformat(), 0)}
        for i in range(days)
    ]
    return {
        "status": "available", "total_attempts": total,
        "attempts_last_30_days": attempts_last_30_days,
        "unique_questions": len(unique_questions),
        "correct": correct, "incorrect": incorrect,
        "needs_review": needs_review, "unverified": unverified,
        "active_days": len(days_seen),
        "last_attempt_at": rows[0].created_at,
        "daily_activity": daily_activity,
        "subjects": subjects,
    }
