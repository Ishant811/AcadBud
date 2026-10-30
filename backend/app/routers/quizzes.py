"""Server-owned Quiz Lab sessions, timed deadlines, grading, and user-scoped history."""
import json
import random
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models import ClassroomAssessment, Question, QuizAttempt, QuizAttemptQuestion, Subject, Topic, Unit, User
from app.schemas.quiz import QuizAnswerUpdate, QuizCreate
from app.services.revision_engine import record_outcome
from app.services.catalogue_access import (
    accessible_questions_query,
    accessible_topic_ids,
    question_is_accessible,
    selected_college_name,
)

router = APIRouter(prefix="/quizzes", tags=["Quiz Lab"])


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    # SQLite returns naive values for DateTime(timezone=True); all values in this
    # service are written as UTC, so interpret legacy-naive values as UTC too.
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _json_list(value):
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except json.JSONDecodeError:
            return None
    return value if isinstance(value, list) else None


def _snapshot(question: Question, topic: Topic, unit: Unit, subject: Subject) -> dict:
    options = _json_list(question.options)
    matrix = _json_list(question.matrix_data)
    blocks = _json_list(question.content_blocks)
    return {
        "question_id": question.id,
        "topic_id": topic.id,
        "topic_name": topic.name,
        "subject_id": subject.id,
        "subject_name": subject.name,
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
        "content_blocks": blocks,
        "image_url": question.image_url,
        # These fields stay in the database snapshot and are never included in an
        # in-progress response. Keeping them here makes a started quiz stable
        # even if its source question is edited or deleted later.
        "answer_text": question.answer_text,
        "solution_text": question.solution_text,
        "answer_verified": bool(question.answer_verified),
        "solution_verified": bool(question.solution_verified),
    }


def _safe_options(snapshot: dict, include_keys: bool = False) -> list[dict] | None:
    options = _json_list(snapshot.get("options"))
    if not options:
        return None
    result = []
    for option in options:
        if not isinstance(option, dict) or not option.get("key") or not option.get("text"):
            continue
        item = {"key": str(option["key"]), "text": str(option["text"])}
        if include_keys:
            item["is_correct"] = bool(option.get("is_correct"))
        result.append(item)
    return result or None


def _question_payload(row: QuizAttemptQuestion, *, reveal_results: bool = False) -> dict:
    snapshot = row.question_snapshot or {}
    result = {
        "id": row.id,
        "question_id": snapshot.get("question_id") or row.question_id,
        "position": row.position,
        "topic_id": snapshot.get("topic_id"),
        "topic_name": snapshot.get("topic_name") or "Topic unavailable",
        "subject_id": snapshot.get("subject_id"),
        "subject_name": snapshot.get("subject_name") or "Subject unavailable",
        "unit_title": snapshot.get("unit_title"),
        "question_text": snapshot.get("question_text", "Question content unavailable."),
        "question_no": snapshot.get("question_no"),
        "paper_code": snapshot.get("paper_code"),
        "exam_year": snapshot.get("exam_year"),
        "exam_type": snapshot.get("exam_type"),
        "marks": snapshot.get("marks", 0),
        "category": snapshot.get("category", "pyq"),
        "question_type": snapshot.get("question_type") or "descriptive",
        "options": _safe_options(snapshot, include_keys=False),
        "matrix_data": _json_list(snapshot.get("matrix_data")),
        "content_blocks": _json_list(snapshot.get("content_blocks")),
        "image_url": snapshot.get("image_url"),
        "selected_option_keys": row.selected_option_keys or [],
        "submitted_answer": row.submitted_answer,
        "marked_for_review": bool(row.marked_for_review),
    }
    if reveal_results:
        options = _safe_options(snapshot, include_keys=True) or []
        choice_type = result["question_type"] in {"single_choice", "multiple_choice"}
        verified_choice = bool(snapshot.get("answer_verified")) and choice_type and any(o["is_correct"] for o in options)
        result.update({
            "outcome": row.outcome or "unanswered",
            "answer_was_verified": bool(row.answer_was_verified),
            "correct_option_keys": [o["key"] for o in options if o["is_correct"]] if verified_choice else [],
            "answer_text": snapshot.get("answer_text") if snapshot.get("answer_verified") else None,
            "solution_text": snapshot.get("solution_text") if snapshot.get("solution_verified") else None,
            "answer_verified": bool(snapshot.get("answer_verified")),
            "solution_verified": bool(snapshot.get("solution_verified")),
        })
    return result


def _attempt_meta(attempt: QuizAttempt) -> dict:
    return {
        "id": attempt.id,
        "assessment_id": attempt.assessment_id,
        "title": attempt.title,
        "mode": attempt.mode,
        "status": attempt.status,
        "subject_id": attempt.subject_id,
        "topic_id": attempt.topic_id,
        "total_questions": attempt.total_questions,
        "time_limit_seconds": attempt.time_limit_seconds,
        "started_at": _utc(attempt.started_at),
        "deadline_at": _utc(attempt.deadline_at),
        "submitted_at": _utc(attempt.submitted_at),
        "elapsed_seconds": attempt.elapsed_seconds,
        "correct_count": attempt.correct_count,
        "incorrect_count": attempt.incorrect_count,
        "needs_review_count": attempt.needs_review_count,
        "unanswered_count": attempt.unanswered_count,
        "gradable_count": attempt.gradable_count,
        "score_percent": attempt.score_percent,
    }


def _attempt_payload(attempt: QuizAttempt, *, reveal_results: bool = False, include_questions: bool = True) -> dict:
    result = _attempt_meta(attempt)
    if include_questions:
        result["questions"] = [
            _question_payload(row, reveal_results=reveal_results)
            for row in sorted(attempt.questions, key=lambda item: item.position)
        ]
    return result


def _finalize(attempt: QuizAttempt, db: Session, *, timed_out: bool = False, at: datetime | None = None) -> QuizAttempt:
    """Idempotently grade every question from its server-held immutable snapshot."""
    if attempt.status != "in_progress":
        return attempt
    now = at or _now()
    started = _utc(attempt.started_at) or now
    end_time = _utc(attempt.deadline_at) if timed_out and attempt.deadline_at else now
    end_time = end_time or now
    attempt.submitted_at = end_time
    attempt.elapsed_seconds = max(0, int((end_time - started).total_seconds()))
    attempt.status = "timed_out" if timed_out else "submitted"

    correct = incorrect = needs_review = unanswered = gradable = 0
    for row in sorted(attempt.questions, key=lambda item: item.position):
        snapshot = row.question_snapshot or {}
        options = _safe_options(snapshot, include_keys=True) or []
        question_type = snapshot.get("question_type") or "descriptive"
        is_choice = question_type in {"single_choice", "multiple_choice"}
        correct_keys = {item["key"].casefold() for item in options if item["is_correct"]}
        can_grade = bool(snapshot.get("answer_verified")) and is_choice and bool(correct_keys)
        if can_grade:
            gradable += 1
        selected = {str(key).casefold() for key in (row.selected_option_keys or [])}
        answered = bool(selected) or bool((row.submitted_answer or "").strip())
        row.answer_was_verified = can_grade
        if not answered:
            row.outcome = "unanswered"
            unanswered += 1
        elif can_grade:
            is_correct = selected == correct_keys
            row.outcome = "correct" if is_correct else "incorrect"
            if is_correct:
                correct += 1
            else:
                incorrect += 1
        elif is_choice:
            row.outcome = "unverified"
            needs_review += 1
        else:
            row.outcome = "needs_review"
            needs_review += 1

        if row.question_id is not None:
            record_outcome(
                db,
                user_id=attempt.user_id,
                question_id=row.question_id,
                topic_id=snapshot.get("topic_id"),
                outcome=row.outcome or "unverified",
                reviewed_at=end_time,
            )

    attempt.correct_count = correct
    attempt.incorrect_count = incorrect
    attempt.needs_review_count = needs_review
    attempt.unanswered_count = unanswered
    attempt.gradable_count = gradable
    attempt.score_percent = round((correct / gradable) * 100, 1) if gradable else None
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    # Force load of the child rows before the request session closes.
    _ = attempt.questions
    return attempt


def _owned_attempt(attempt_id: int, user: User, db: Session, *, lock: bool = False) -> QuizAttempt:
    query = select(QuizAttempt).options(selectinload(QuizAttempt.questions)).where(
        QuizAttempt.id == attempt_id, QuizAttempt.user_id == user.id
    )
    if lock:
        query = query.with_for_update()
    attempt = db.scalars(query).first()
    if attempt is None:
        # Hide whether an attempt owned by another student exists.
        raise HTTPException(status_code=404, detail="Quiz attempt not found")
    return attempt


def _expire_if_due(attempt: QuizAttempt, db: Session) -> QuizAttempt:
    if attempt.status != "in_progress":
        return attempt
    deadlines = []
    timer_deadline = _utc(attempt.deadline_at)
    if timer_deadline is not None:
        deadlines.append(timer_deadline)
    if attempt.assessment_id is not None:
        assessment = db.get(ClassroomAssessment, attempt.assessment_id)
        assessment_deadline = _utc(assessment.due_at) if assessment is not None else None
        if assessment_deadline is not None:
            deadlines.append(assessment_deadline)
    effective_deadline = min(deadlines) if deadlines else None
    if effective_deadline is not None and _now() >= effective_deadline:
        return _finalize(attempt, db, timed_out=True, at=effective_deadline)
    return attempt


@router.post("", status_code=201)
def create_quiz(body: QuizCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Create an owned quiz from questions the signed-in user can currently access."""
    active_attempts = db.scalars(
        select(QuizAttempt).options(selectinload(QuizAttempt.questions))
        .where(QuizAttempt.user_id == user.id, QuizAttempt.status == "in_progress")
        .order_by(QuizAttempt.started_at.desc(), QuizAttempt.id.desc())
        .with_for_update()
    ).all()
    for active_attempt in active_attempts:
        _expire_if_due(active_attempt, db)
    if any(active.status == "in_progress" for active in active_attempts):
        raise HTTPException(status_code=409, detail="Resume or submit your current quiz before starting another.")
    public_ids, selected_ids = accessible_topic_ids(db, user)
    college_name = selected_college_name(db, user)
    allowed_query = accessible_questions_query(db, user)
    accessible_questions = db.scalars(allowed_query.order_by(Question.id)).all()
    visible = [q for q in accessible_questions if question_is_accessible(q, public_ids, selected_ids, college_name)]

    if body.question_ids:
        requested = set(body.question_ids)
        candidate_by_id = {q.id: q for q in visible if q.id in requested}
        if len(candidate_by_id) != len(requested):
            raise HTTPException(status_code=404, detail="One or more selected questions are unavailable")
        candidates = [candidate_by_id[qid] for qid in body.question_ids]
    else:
        candidates = visible

    if candidates:
        rows = db.execute(
            select(Question.id, Topic, Unit, Subject)
            .join(Topic, Question.topic_id == Topic.id)
            .join(Unit, Topic.unit_id == Unit.id)
            .join(Subject, Unit.subject_id == Subject.id)
            .where(Question.id.in_([q.id for q in candidates]))
        ).all()
        metadata = {question_id: (subject.id, topic, unit, subject) for question_id, topic, unit, subject in rows}
        candidates = [q for q in candidates if q.id in metadata]
    else:
        metadata = {}

    if body.topic_id is not None:
        topic = db.get(Topic, body.topic_id)
        if topic is None:
            raise HTTPException(status_code=404, detail="Topic is unavailable")
        topic_unit = db.get(Unit, topic.unit_id)
        topic_subject_id = topic_unit.subject_id if topic_unit else None
        if body.subject_id is not None and topic_subject_id != body.subject_id:
            raise HTTPException(status_code=422, detail="The selected topic does not belong to that subject")
        candidates = [q for q in candidates if q.topic_id == body.topic_id]
    if body.subject_id is not None:
        subject = db.get(Subject, body.subject_id)
        if subject is None:
            raise HTTPException(status_code=404, detail="Subject is unavailable")
        candidates = [q for q in candidates if metadata.get(q.id, (None,))[0] == body.subject_id]
    if body.category is not None:
        candidates = [q for q in candidates if q.category == body.category]
    if body.exam_year is not None:
        candidates = [q for q in candidates if q.exam_year is not None and int(q.exam_year) == body.exam_year]
    search = (body.search or "").strip().casefold()
    if search:
        candidates = [q for q in candidates if search in " ".join(
            str(value or "") for value in (q.question_text, q.exam_type, q.paper_code, q.question_no)
        ).casefold()]

    if body.question_ids and body.topic_id is None and body.subject_id is None:
        # Explicit saved-question sets preserve the requested collection's order;
        # question_count remains a cap so the standard builder controls quiz length.
        candidates = candidates
    if len(candidates) < body.question_count:
        raise HTTPException(
            status_code=422,
            detail=f"Only {len(candidates)} accessible question(s) match this selection; choose fewer questions or a broader scope.",
        )
    picked = random.SystemRandom().sample(candidates, body.question_count)
    picked_metadata = metadata

    if body.topic_id is not None:
        topic_record = db.get(Topic, body.topic_id)
        unit_record = db.get(Unit, topic_record.unit_id) if topic_record else None
        subject_record = db.get(Subject, unit_record.subject_id) if unit_record else None
        title_scope = topic_record.name if topic_record else "Topic quiz"
        subject_id = subject_record.id if subject_record else body.subject_id
    elif body.subject_id is not None:
        subject_id = body.subject_id
        title_scope = db.get(Subject, body.subject_id).name
    else:
        subject_id = None
        title_scope = "Mixed topics" if body.mode != "saved" else "Saved questions"

    now = _now()
    duration = body.duration_minutes * 60 if body.duration_minutes is not None else None
    attempt = QuizAttempt(
        user_id=user.id,
        subject_id=subject_id,
        topic_id=body.topic_id,
        title=(body.title or f"{title_scope} quiz").strip()[:140],
        mode=body.mode,
        status="in_progress",
        total_questions=body.question_count,
        time_limit_seconds=duration,
        started_at=now,
        deadline_at=now + timedelta(seconds=duration) if duration else None,
    )
    try:
        db.add(attempt)
        db.flush()
        for position, question in enumerate(picked):
            _, topic, unit, subject = picked_metadata[question.id]
            db.add(QuizAttemptQuestion(
                quiz_attempt_id=attempt.id,
                question_id=question.id,
                position=position,
                question_snapshot=_snapshot(question, topic, unit, subject),
            ))
        db.commit()
    except IntegrityError as error:
        db.rollback()
        # The partial unique index is the final guard against simultaneous create
        # requests that race past the active-attempt lookup.
        raise HTTPException(status_code=409, detail="Resume or submit your current quiz before starting another.") from error
    return _attempt_payload(_owned_attempt(attempt.id, user, db), include_questions=True)


@router.get("/active")
def get_active_quiz(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    attempts = db.scalars(
        select(QuizAttempt).options(selectinload(QuizAttempt.questions))
        .where(QuizAttempt.user_id == user.id, QuizAttempt.status == "in_progress")
        .order_by(QuizAttempt.started_at.desc(), QuizAttempt.id.desc())
    ).all()
    for attempt in attempts:
        _expire_if_due(attempt, db)
    active = next((item for item in attempts if item.status == "in_progress"), None)
    return _attempt_payload(active, include_questions=False) if active else None


@router.get("/history")
def list_quiz_history(
    limit: int = Query(30, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempts = db.scalars(
        select(QuizAttempt).where(
            QuizAttempt.user_id == user.id,
            QuizAttempt.status.in_(["submitted", "timed_out"]),
        ).order_by(QuizAttempt.submitted_at.desc(), QuizAttempt.id.desc())
        .offset(offset).limit(limit)
    ).all()
    return {"items": [_attempt_meta(item) for item in attempts], "limit": limit, "offset": offset}


@router.get("/{attempt_id}")
def get_quiz_attempt(attempt_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    attempt = _owned_attempt(attempt_id, user, db, lock=True)
    attempt = _expire_if_due(attempt, db)
    return _attempt_payload(attempt, include_questions=attempt.status == "in_progress")


@router.patch("/{attempt_id}/questions/{attempt_question_id}")
def update_quiz_answer(
    attempt_id: int,
    attempt_question_id: int,
    body: QuizAnswerUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempt = _owned_attempt(attempt_id, user, db, lock=True)
    attempt = _expire_if_due(attempt, db)
    if attempt.status != "in_progress":
        raise HTTPException(status_code=409, detail="This quiz has ended. Its answers can no longer be changed.")
    row = next((item for item in attempt.questions if item.id == attempt_question_id), None)
    if row is None:
        raise HTTPException(status_code=404, detail="Question is not part of this quiz")
    snapshot = row.question_snapshot or {}
    question_type = snapshot.get("question_type") or "descriptive"
    selected = body.selected_option_keys or []
    if selected and question_type not in {"single_choice", "multiple_choice"}:
        raise HTTPException(status_code=422, detail="This question does not accept option selections")
    if question_type == "single_choice" and len(selected) > 1:
        raise HTTPException(status_code=422, detail="Select only one option")
    options = _safe_options(snapshot, include_keys=False) or []
    known_keys = {item["key"].casefold() for item in options}
    if any(key.casefold() not in known_keys for key in selected):
        raise HTTPException(status_code=422, detail="One or more selected options are invalid")
    if selected and body.submitted_answer:
        raise HTTPException(status_code=422, detail="Provide option selections or a written answer, not both")
    if body.submitted_answer and question_type in {"single_choice", "multiple_choice"}:
        raise HTTPException(status_code=422, detail="Choice questions require option selections")
    row.selected_option_keys = selected or None
    row.submitted_answer = body.submitted_answer
    row.marked_for_review = body.marked_for_review
    db.add(row)
    db.commit()
    db.refresh(row)
    return _question_payload(row, reveal_results=False)


@router.post("/{attempt_id}/submit")
def submit_quiz(attempt_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    attempt = _owned_attempt(attempt_id, user, db, lock=True)
    if attempt.status == "in_progress":
        deadline = _utc(attempt.deadline_at)
        timed_out = bool(deadline is not None and _now() >= deadline)
        attempt = _finalize(attempt, db, timed_out=timed_out, at=deadline if timed_out else None)
    return _attempt_payload(_owned_attempt(attempt.id, user, db), reveal_results=True, include_questions=True)


@router.get("/{attempt_id}/results")
def get_quiz_results(attempt_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    attempt = _owned_attempt(attempt_id, user, db, lock=True)
    attempt = _expire_if_due(attempt, db)
    if attempt.status == "in_progress":
        raise HTTPException(status_code=409, detail="Submit the quiz before opening its results")
    return _attempt_payload(attempt, reveal_results=True, include_questions=True)
