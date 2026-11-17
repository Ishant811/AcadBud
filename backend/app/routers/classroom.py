"""Faculty-published cohort assessments, reusing Quiz Lab sessions and grading."""
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.deps import get_current_user, is_platform_admin
from app.models import (
    AuditEvent,
    ClassMembership,
    ClassroomAssessment,
    CollegeSyllabusSelection,
    CollegeTopicOverride,
    Cohort,
    College,
    FacultyAssignment,
    Question,
    QuizAttempt,
    SemesterOffering,
    QuizAttemptQuestion,
    Subject,
    StudentStudyProfile,
    SyllabusVersion,
    SyllabusVersionSubject,
    SyllabusVersionTopic,
    SyllabusVersionUnit,
    Topic,
    Unit,
    User,
)
from app.routers.quizzes import _attempt_payload, _expire_if_due, _now, _owned_attempt, _snapshot, _utc
from app.schemas.classroom import ClassroomAssessmentCreate, ClassroomAssessmentUpdate
from app.services.catalogue_access import (
    accessible_topic_ids,
    question_is_accessible,
    selected_student_subject_ids,
)

router = APIRouter(prefix="/classroom", tags=["Classroom Assessments"])


def _is_manager(db: Session, user: User, cohort_id: int, subject_id: int) -> bool:
    if is_platform_admin(db, user.id):
        return True
    return db.scalars(select(FacultyAssignment.id).where(
        FacultyAssignment.user_id == user.id,
        FacultyAssignment.cohort_id == cohort_id,
        FacultyAssignment.subject_id == subject_id,
        FacultyAssignment.is_active.is_(True),
    ).limit(1)).first() is not None


def _require_manager(db: Session, user: User, cohort_id: int, subject_id: int) -> None:
    if not _is_manager(db, user, cohort_id, subject_id):
        raise HTTPException(status_code=404, detail="Classroom assessment scope not found")


def _require_assessment_manager(db: Session, user: User, assessment: ClassroomAssessment) -> None:
    _require_manager(db, user, assessment.cohort_id, assessment.subject_id)


def _normal_datetime(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _validate_dates(available_from: datetime | None, due_at: datetime | None) -> None:
    available = _normal_datetime(available_from)
    due = _normal_datetime(due_at)
    if available and due and available >= due:
        raise HTTPException(status_code=422, detail="The due time must be after the availability time")


def _cohort_subject_topic_ids(db: Session, cohort_id: int, subject_id: int) -> set[int]:
    """Return topics in the single active published syllabus for this exact cohort/subject."""
    selections = db.scalars(select(CollegeSyllabusSelection).where(
        CollegeSyllabusSelection.cohort_id == cohort_id,
        CollegeSyllabusSelection.is_active.is_(True),
    ).limit(2)).all()
    # Ambiguous/missing syllabus scope fails closed rather than mixing curricula.
    if len(selections) != 1:
        return set()
    selection = selections[0]
    version = db.get(SyllabusVersion, selection.syllabus_version_id)
    if version is None or version.status != "published":
        return set()
    active_offerings = list(db.scalars(select(SemesterOffering.semester).where(
        SemesterOffering.cohort_id == cohort_id,
        SemesterOffering.is_active.is_(True),
    ).limit(2)).all())
    # Classroom authoring is cohort-scoped. Until the cohort has one clear
    # active semester offering, do not merge two semester placements.
    if len(active_offerings) != 1:
        return set()
    current_semester = active_offerings[0]
    rows = db.execute(
        select(SyllabusVersionTopic.topic_id, SyllabusVersionTopic.id)
        .join(SyllabusVersionUnit, SyllabusVersionUnit.id == SyllabusVersionTopic.version_unit_id)
        .join(SyllabusVersionSubject, SyllabusVersionSubject.id == SyllabusVersionUnit.version_subject_id)
        .where(
            SyllabusVersionSubject.syllabus_version_id == version.id,
            SyllabusVersionSubject.subject_id == subject_id,
            SyllabusVersionSubject.semester == current_semester,
        )
    ).all()
    excluded_version_topic_ids = set(db.scalars(select(CollegeTopicOverride.version_topic_id).where(
        CollegeTopicOverride.selection_id == selection.id,
        CollegeTopicOverride.is_excluded.is_(True),
    )).all())
    return {topic_id for topic_id, version_topic_id in rows if version_topic_id not in excluded_version_topic_ids}


def _question_rows_for_subject(
    db: Session,
    user: User,
    cohort_id: int,
    subject_id: int,
    question_ids: list[int] | None = None,
    search: str = "",
    limit: int = 200,
):
    """Resolve questions inside the selected cohort's published curriculum, not a union of faculty scopes."""
    topic_ids = _cohort_subject_topic_ids(db, cohort_id, subject_id)
    if not topic_ids:
        return []
    cohort = db.get(Cohort, cohort_id)
    college = db.get(College, cohort.college_id) if cohort else None
    public_ids, _ = accessible_topic_ids(db, user)
    college_name = college.name if college else None
    query = (
        select(Question, Topic, Unit, Subject)
        .join(Topic, Question.topic_id == Topic.id)
        .join(Unit, Topic.unit_id == Unit.id)
        .join(Subject, Unit.subject_id == Subject.id)
        .where(Subject.id == subject_id, Topic.id.in_(topic_ids))
    )
    if question_ids is not None:
        query = query.where(Question.id.in_(question_ids))
    if search.strip():
        needle = f"%{search.strip()[:100]}%"
        query = query.where(Question.question_text.ilike(needle))
    rows = db.execute(query.order_by(Question.id).limit(max(1, min(limit, 300)))).all()
    return [
        (question, topic, unit, subject)
        for question, topic, unit, subject in rows
        if question_is_accessible(question, public_ids, topic_ids, college_name)
    ]


def _safe_question(question: Question, topic: Topic, unit: Unit, subject: Subject) -> dict:
    raw_options = question.options
    if isinstance(raw_options, str):
        import json
        try:
            raw_options = json.loads(raw_options)
        except json.JSONDecodeError:
            raw_options = None
    options = [
        {"key": str(option.get("key", "")), "text": str(option.get("text", ""))}
        for option in (raw_options or [])
        if isinstance(option, dict) and option.get("key") and option.get("text")
    ] or None
    return {
        "id": question.id,
        "subject_id": subject.id,
        "subject_name": subject.name,
        "topic_id": topic.id,
        "topic_name": topic.name,
        "unit_title": unit.title,
        "question_text": question.question_text,
        "question_no": question.question_no,
        "paper_code": question.paper_code,
        "exam_year": question.exam_year,
        "exam_type": question.exam_type,
        "category": question.category,
        "question_type": question.question_type or "descriptive",
        "marks": question.marks,
        "options": options,
        "answer_verified": bool(question.answer_verified),
        "solution_verified": bool(question.solution_verified),
    }


def _assessment_scope(db: Session, assessment: ClassroomAssessment) -> dict:
    cohort = db.get(Cohort, assessment.cohort_id)
    college = db.get(College, cohort.college_id) if cohort else None
    subject = db.get(Subject, assessment.subject_id)
    return {
        "cohort": cohort,
        "college": college,
        "subject": subject,
    }


def _assessment_times(assessment: ClassroomAssessment, now: datetime | None = None) -> str:
    now = now or _now()
    if assessment.status == "draft":
        return "draft"
    if assessment.status == "closed":
        return "closed"
    if assessment.status == "archived":
        return "archived"
    available = _normal_datetime(assessment.available_from)
    due = _normal_datetime(assessment.due_at)
    if available and now < available:
        return "upcoming"
    if due and now >= due:
        return "expired"
    return "open"


def _faculty_assessment_payload(db: Session, assessment: ClassroomAssessment) -> dict:
    scope = _assessment_scope(db, assessment)
    attempt_count = int(db.scalar(select(func.count(QuizAttempt.id)).where(QuizAttempt.assessment_id == assessment.id)) or 0)
    completed_count = int(db.scalar(select(func.count(QuizAttempt.id)).where(
        QuizAttempt.assessment_id == assessment.id,
        QuizAttempt.status.in_(["submitted", "timed_out"]),
    )) or 0)
    unique_students = int(db.scalar(select(func.count(func.distinct(QuizAttempt.user_id))).where(QuizAttempt.assessment_id == assessment.id)) or 0)
    student_count = int(db.scalar(select(func.count(ClassMembership.id)).where(
        ClassMembership.cohort_id == assessment.cohort_id,
        ClassMembership.is_active.is_(True),
        ClassMembership.role == "student",
    )) or 0)
    return {
        "id": assessment.id,
        "title": assessment.title,
        "instructions": assessment.instructions,
        "cohort_id": assessment.cohort_id,
        "cohort_label": f"{scope['cohort'].branch} · {scope['cohort'].admission_year}" if scope["cohort"] else "Cohort unavailable",
        "college_name": scope["college"].name if scope["college"] else None,
        "subject_id": assessment.subject_id,
        "subject_name": scope["subject"].name if scope["subject"] else "Subject unavailable",
        "question_count": len(assessment.question_ids or []),
        "question_ids": list(assessment.question_ids or []),
        "duration_minutes": assessment.duration_minutes,
        "attempt_limit": assessment.attempt_limit,
        "available_from": _normal_datetime(assessment.available_from),
        "due_at": _normal_datetime(assessment.due_at),
        "status": assessment.status,
        "availability_state": _assessment_times(assessment),
        "created_at": _normal_datetime(assessment.created_at),
        "published_at": _normal_datetime(assessment.published_at),
        "closed_at": _normal_datetime(assessment.closed_at),
        "attempt_count": attempt_count,
        "completed_attempt_count": completed_count,
        "students_started": unique_students,
        "students_in_cohort": student_count,
    }


def _student_assessment_payload(db: Session, assessment: ClassroomAssessment, user: User, attempts_by_assessment: dict[int, list[QuizAttempt]]) -> dict:
    scope = _assessment_scope(db, assessment)
    attempts = sorted(attempts_by_assessment.get(assessment.id, []), key=lambda item: (_normal_datetime(item.started_at) or _now(), item.id), reverse=True)
    latest = attempts[0] if attempts else None
    completed = [item for item in attempts if item.status in {"submitted", "timed_out"}]
    scored = [item.score_percent for item in completed if item.score_percent is not None]
    now = _now()
    state = _assessment_times(assessment, now)
    membership = db.scalars(select(ClassMembership.id).where(
        ClassMembership.user_id == user.id,
        ClassMembership.cohort_id == assessment.cohort_id,
        ClassMembership.is_active.is_(True),
        ClassMembership.role == "student",
    )).first()
    # The caller filters to the user's cohort before serializing; this check is an
    # additional defensive assertion in case the helper is reused elsewhere.
    if membership is None:
        raise HTTPException(status_code=404, detail="Classroom assessment not found")
    remaining_attempts = max(0, assessment.attempt_limit - len(attempts))
    active_attempt = next((item for item in attempts if item.status == "in_progress"), None)
    return {
        "id": assessment.id,
        "title": assessment.title,
        "instructions": assessment.instructions,
        "cohort_id": assessment.cohort_id,
        "cohort_label": f"{scope['cohort'].branch} · {scope['cohort'].admission_year}" if scope["cohort"] else "Cohort unavailable",
        "subject_id": assessment.subject_id,
        "subject_name": scope["subject"].name if scope["subject"] else "Subject unavailable",
        "question_count": len(assessment.question_ids or []),
        "duration_minutes": assessment.duration_minutes,
        "attempt_limit": assessment.attempt_limit,
        "available_from": _normal_datetime(assessment.available_from),
        "due_at": _normal_datetime(assessment.due_at),
        "status": assessment.status,
        "availability_state": state,
        "my_attempt_count": len(attempts),
        "remaining_attempts": remaining_attempts,
        "active_attempt_id": active_attempt.id if active_attempt else None,
        "latest_attempt": {
            "id": latest.id,
            "status": latest.status,
            "score_percent": latest.score_percent,
            "correct_count": latest.correct_count,
            "gradable_count": latest.gradable_count,
            "submitted_at": _normal_datetime(latest.submitted_at),
        } if latest else None,
        "best_score_percent": max(scored) if scored else None,
        "can_start": state == "open" and remaining_attempts > 0 and active_attempt is None,
    }


def _load_snapshots_for_question_ids(db: Session, user: User, cohort_id: int, subject_id: int, question_ids: list[int]) -> list[dict]:
    rows = _question_rows_for_subject(db, user, cohort_id, subject_id, question_ids=question_ids, limit=100)
    by_id = {question.id: (question, topic, unit, subject) for question, topic, unit, subject in rows}
    if len(by_id) != len(set(question_ids)):
        raise HTTPException(status_code=404, detail="One or more questions are unavailable in this assigned subject scope")
    return [_snapshot(*by_id[question_id]) for question_id in question_ids]


def _audit(db: Session, user: User, assessment: ClassroomAssessment, action: str):
    scope = _assessment_scope(db, assessment)
    db.add(AuditEvent(
        actor_user_id=user.id,
        college_id=scope["cohort"].college_id if scope["cohort"] else None,
        action=action,
        resource_type="classroom_assessment",
        resource_id=str(assessment.id),
        event_data={
            "cohort_id": assessment.cohort_id,
            "subject_id": assessment.subject_id,
            "status": assessment.status,
            "question_count": len(assessment.question_ids or []),
        },
    ))


@router.get("/question-bank")
def list_assessment_questions(
    subject_id: int = Query(gt=0),
    search: str = Query(default="", max_length=100),
    limit: int = Query(default=150, ge=1, le=300),
    cohort_id: int = Query(gt=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return a safe authoring picker only inside the caller's assigned teaching scope."""
    _require_manager(db, user, cohort_id, subject_id)
    if db.get(Subject, subject_id) is None or db.get(Cohort, cohort_id) is None:
        raise HTTPException(status_code=404, detail="Subject or cohort not found")
    rows = _question_rows_for_subject(db, user, cohort_id, subject_id, search=search, limit=limit)
    return {"items": [_safe_question(*row) for row in rows], "limit": limit, "count": len(rows)}


@router.get("/assessments")
def list_student_assessments(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """List published assessments only for the signed-in student's active cohort."""
    profile = db.get(StudentStudyProfile, user.id)
    if profile is None or profile.cohort_id is None:
        return {"items": [], "scope_available": False}
    membership = db.scalars(select(ClassMembership).where(
        ClassMembership.user_id == user.id,
        ClassMembership.cohort_id == profile.cohort_id,
        ClassMembership.is_active.is_(True),
        ClassMembership.role == "student",
    ).limit(1)).first()
    if membership is None:
        return {"items": [], "scope_available": False}
    selected_subject_ids = selected_student_subject_ids(db, user)
    if not selected_subject_ids:
        return {"items": [], "scope_available": True, "cohort_id": membership.cohort_id, "subject_selection_required": True}
    assessments = db.scalars(select(ClassroomAssessment).where(
        ClassroomAssessment.cohort_id == membership.cohort_id,
        ClassroomAssessment.subject_id.in_(selected_subject_ids),
        ClassroomAssessment.status.in_(["published", "closed"]),
    ).order_by(ClassroomAssessment.due_at.is_(None), ClassroomAssessment.due_at, ClassroomAssessment.id.desc())).all()
    ids = [item.id for item in assessments]
    attempts = db.scalars(select(QuizAttempt).where(
        QuizAttempt.user_id == user.id,
        QuizAttempt.assessment_id.in_(ids),
    ).order_by(QuizAttempt.started_at.desc(), QuizAttempt.id.desc())).all() if ids else []
    by_assessment = defaultdict(list)
    for attempt in attempts:
        if attempt.status == "in_progress":
            _expire_if_due(attempt, db)
        by_assessment[attempt.assessment_id].append(attempt)
    return {
        "items": [_student_assessment_payload(db, assessment, user, by_assessment) for assessment in assessments],
        "scope_available": True,
        "cohort_id": membership.cohort_id,
    }


@router.get("/faculty/assessments")
def list_faculty_assessments(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """List assessments only within current faculty assignments (or for platform admins)."""
    if is_platform_admin(db, user.id):
        assessments = db.scalars(select(ClassroomAssessment).order_by(ClassroomAssessment.created_at.desc(), ClassroomAssessment.id.desc()).limit(200)).all()
    else:
        assignments = db.scalars(select(FacultyAssignment).where(
            FacultyAssignment.user_id == user.id,
            FacultyAssignment.is_active.is_(True),
        )).all()
        if not assignments:
            raise HTTPException(status_code=403, detail="An active faculty assignment is required")
        clauses = [(ClassroomAssessment.cohort_id == item.cohort_id) & (ClassroomAssessment.subject_id == item.subject_id) for item in assignments]
        from sqlalchemy import or_
        assessments = db.scalars(select(ClassroomAssessment).where(or_(*clauses)).order_by(ClassroomAssessment.created_at.desc(), ClassroomAssessment.id.desc()).limit(200)).all()
    return {"items": [_faculty_assessment_payload(db, item) for item in assessments], "count": len(assessments)}


@router.post("/assessments", status_code=201)
def create_assessment(body: ClassroomAssessmentCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_manager(db, user, body.cohort_id, body.subject_id)
    cohort = db.get(Cohort, body.cohort_id)
    subject = db.get(Subject, body.subject_id)
    if cohort is None or subject is None:
        raise HTTPException(status_code=404, detail="Cohort or subject not found")
    _validate_dates(body.available_from, body.due_at)
    snapshots = _load_snapshots_for_question_ids(db, user, body.cohort_id, body.subject_id, body.question_ids)
    now = _now()
    if body.publish_immediately:
        due = _normal_datetime(body.due_at)
        available = _normal_datetime(body.available_from)
        if due is not None and due <= now:
            raise HTTPException(status_code=422, detail="Cannot publish an assessment whose due time has passed")
        if available is not None and available <= now and due is not None and due <= now:
            raise HTTPException(status_code=422, detail="The assessment window has already ended")
    assessment = ClassroomAssessment(
        faculty_user_id=user.id,
        cohort_id=cohort.id,
        subject_id=subject.id,
        title=body.title,
        instructions=body.instructions,
        question_ids=list(body.question_ids),
        question_snapshots=snapshots,
        duration_minutes=body.duration_minutes,
        attempt_limit=body.attempt_limit,
        available_from=body.available_from,
        due_at=body.due_at,
        status="published" if body.publish_immediately else "draft",
        published_at=now if body.publish_immediately else None,
    )
    db.add(assessment)
    db.flush()
    _audit(db, user, assessment, "classroom_assessment.published" if body.publish_immediately else "classroom_assessment.created")
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Assessment could not be saved with the supplied configuration") from exc
    db.refresh(assessment)
    return _faculty_assessment_payload(db, assessment)


@router.patch("/assessments/{assessment_id}")
def update_assessment(assessment_id: int, body: ClassroomAssessmentUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    assessment = db.get(ClassroomAssessment, assessment_id)
    if assessment is None:
        raise HTTPException(status_code=404, detail="Assessment not found")
    _require_assessment_manager(db, user, assessment)
    if assessment.status != "draft":
        raise HTTPException(status_code=409, detail="Only draft assessments can be edited")
    changes = body.model_dump(exclude_unset=True)
    if "title" in changes and changes["title"] is not None:
        assessment.title = " ".join(changes["title"].split())
    if "instructions" in changes:
        assessment.instructions = (changes["instructions"] or "").strip() or None
    if "duration_minutes" in changes:
        assessment.duration_minutes = changes["duration_minutes"]
    if "attempt_limit" in changes and changes["attempt_limit"] is not None:
        assessment.attempt_limit = changes["attempt_limit"]
    if "available_from" in changes:
        assessment.available_from = changes["available_from"]
    if "due_at" in changes:
        assessment.due_at = changes["due_at"]
    _validate_dates(assessment.available_from, assessment.due_at)
    if "question_ids" in changes and changes["question_ids"] is not None:
        assessment.question_ids = list(changes["question_ids"])
        assessment.question_snapshots = _load_snapshots_for_question_ids(db, user, assessment.cohort_id, assessment.subject_id, assessment.question_ids)
    assessment.updated_at = _now()
    _audit(db, user, assessment, "classroom_assessment.updated")
    db.commit()
    db.refresh(assessment)
    return _faculty_assessment_payload(db, assessment)


@router.post("/assessments/{assessment_id}/publish")
def publish_assessment(assessment_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    assessment = db.get(ClassroomAssessment, assessment_id)
    if assessment is None:
        raise HTTPException(status_code=404, detail="Assessment not found")
    _require_assessment_manager(db, user, assessment)
    if assessment.status != "draft":
        raise HTTPException(status_code=409, detail="Only a draft assessment can be published")
    now = _now()
    due = _normal_datetime(assessment.due_at)
    if due is not None and due <= now:
        raise HTTPException(status_code=422, detail="Cannot publish an assessment whose due time has passed")
    _validate_dates(assessment.available_from, assessment.due_at)
    if not assessment.question_snapshots or not assessment.question_ids:
        raise HTTPException(status_code=422, detail="Add at least one question before publishing")
    assessment.status = "published"
    assessment.published_at = now
    assessment.closed_at = None
    _audit(db, user, assessment, "classroom_assessment.published")
    db.commit()
    db.refresh(assessment)
    return _faculty_assessment_payload(db, assessment)


@router.post("/assessments/{assessment_id}/close")
def close_assessment(assessment_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    assessment = db.get(ClassroomAssessment, assessment_id)
    if assessment is None:
        raise HTTPException(status_code=404, detail="Assessment not found")
    _require_assessment_manager(db, user, assessment)
    if assessment.status != "published":
        raise HTTPException(status_code=409, detail="Only a published assessment can be closed")
    assessment.status = "closed"
    assessment.closed_at = _now()
    _audit(db, user, assessment, "classroom_assessment.closed")
    db.commit()
    db.refresh(assessment)
    return _faculty_assessment_payload(db, assessment)


@router.post("/assessments/{assessment_id}/start", status_code=201)
def start_assessment(assessment_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    assessment = db.get(ClassroomAssessment, assessment_id)
    if assessment is None or assessment.status != "published":
        raise HTTPException(status_code=404, detail="Assessment not found")
    # Match the student's currently selected cohort as well as active membership.
    # This prevents direct API calls from starting an assessment hidden by the
    # selected-cohort student list when an account has multiple memberships.
    profile = db.get(StudentStudyProfile, user.id)
    if profile is None or profile.cohort_id != assessment.cohort_id:
        raise HTTPException(status_code=404, detail="Assessment not found")
    membership = db.scalars(select(ClassMembership).where(
        ClassMembership.user_id == user.id,
        ClassMembership.cohort_id == assessment.cohort_id,
        ClassMembership.is_active.is_(True),
        ClassMembership.role == "student",
    )).first()
    if membership is None:
        raise HTTPException(status_code=404, detail="Assessment not found")
    if assessment.subject_id not in selected_student_subject_ids(db, user):
        raise HTTPException(status_code=404, detail="Assessment not found")
    now = _now()
    state = _assessment_times(assessment, now)
    if state == "upcoming":
        raise HTTPException(status_code=409, detail="This assessment is not available yet")
    if state == "expired":
        raise HTTPException(status_code=409, detail="The assessment deadline has passed")
    if state != "open":
        raise HTTPException(status_code=409, detail="This assessment is not accepting attempts")

    active_attempts = db.scalars(select(QuizAttempt).options(selectinload(QuizAttempt.questions)).where(
        QuizAttempt.user_id == user.id,
        QuizAttempt.status == "in_progress",
    ).order_by(QuizAttempt.started_at.desc(), QuizAttempt.id.desc()).with_for_update()).all()
    for current in active_attempts:
        _expire_if_due(current, db)
    current = next((item for item in active_attempts if item.status == "in_progress"), None)
    if current is not None:
        if current.assessment_id == assessment.id:
            return _attempt_payload(_owned_attempt(current.id, user, db), include_questions=True)
        raise HTTPException(status_code=409, detail="Finish or submit your current quiz before starting this assessment")

    previous_attempts = db.scalars(select(QuizAttempt).where(
        QuizAttempt.user_id == user.id,
        QuizAttempt.assessment_id == assessment.id,
    )).all()
    if len(previous_attempts) >= assessment.attempt_limit:
        raise HTTPException(status_code=409, detail="You have used all attempts allowed for this assessment")

    snapshots = assessment.question_snapshots or []
    if not 1 <= len(snapshots) <= 100:
        raise HTTPException(status_code=409, detail="The assessment question set is unavailable")
    duration = assessment.duration_minutes * 60 if assessment.duration_minutes else None
    deadline_candidates = []
    if duration:
        deadline_candidates.append(now + timedelta(seconds=duration))
    due = _normal_datetime(assessment.due_at)
    if due:
        deadline_candidates.append(due)
    deadline = min(deadline_candidates) if deadline_candidates else None
    attempt = QuizAttempt(
        assessment_id=assessment.id,
        user_id=user.id,
        subject_id=assessment.subject_id,
        title=assessment.title,
        mode="mixed",
        status="in_progress",
        total_questions=len(snapshots),
        time_limit_seconds=duration,
        started_at=now,
        deadline_at=deadline if duration else None,
    )
    db.add(attempt)
    try:
        db.flush()
        for position, snapshot in enumerate(snapshots):
            db.add(QuizAttemptQuestion(
                quiz_attempt_id=attempt.id,
                question_id=snapshot.get("question_id"),
                position=position,
                question_snapshot=snapshot,
            ))
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Another quiz attempt is already active. Resume or submit it first.") from exc
    return _attempt_payload(_owned_attempt(attempt.id, user, db), include_questions=True)


@router.get("/assessments/{assessment_id}/results")
def assessment_results(assessment_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    assessment = db.get(ClassroomAssessment, assessment_id)
    if assessment is None:
        raise HTTPException(status_code=404, detail="Assessment not found")
    _require_assessment_manager(db, user, assessment)
    rows = db.execute(
        select(QuizAttempt, User)
        .join(User, User.id == QuizAttempt.user_id)
        .where(QuizAttempt.assessment_id == assessment.id)
        .order_by(QuizAttempt.started_at.desc(), QuizAttempt.id.desc())
    ).all()
    by_student = defaultdict(list)
    topic_data = defaultdict(lambda: {"attempts": 0, "correct": 0, "incorrect": 0, "needs_review": 0, "unverified": 0, "unanswered": 0})
    for attempt, student in rows:
        if attempt.status in {"submitted", "timed_out"}:
            for response in attempt.questions:
                snapshot = response.question_snapshot or {}
                topic_key = (snapshot.get("topic_id"), snapshot.get("topic_name") or "Topic unavailable")
                item = topic_data[topic_key]
                item["attempts"] += 1
                outcome = response.outcome if response.outcome in {"correct", "incorrect", "needs_review", "unverified", "unanswered"} else "unverified"
                item[outcome] += 1
        by_student[student.id].append((attempt, student))
    student_results = []
    for _, student_attempts in by_student.items():
        student = student_attempts[0][1]
        attempts = [item[0] for item in student_attempts]
        latest = attempts[0]
        completed = [item for item in attempts if item.status in {"submitted", "timed_out"}]
        scores = [item.score_percent for item in completed if item.score_percent is not None]
        student_results.append({
            "user_id": student.id,
            "display_name": student.full_name or student.email.split("@")[0],
            "email": student.email,
            "attempt_count": len(attempts),
            "completed_attempts": len(completed),
            "latest_status": latest.status,
            "latest_score_percent": latest.score_percent if latest.status in {"submitted", "timed_out"} else None,
            "best_score_percent": max(scores) if scores else None,
            "latest_submitted_at": _normal_datetime(latest.submitted_at),
        })
    student_results.sort(key=lambda item: (item["latest_score_percent"] is None, -(item["latest_score_percent"] or 0), item["display_name"].casefold()))
    topic_results = []
    for (topic_id, topic_name), aggregate in topic_data.items():
        gradable = aggregate["correct"] + aggregate["incorrect"]
        topic_results.append({
            "topic_id": topic_id,
            "topic_name": topic_name,
            **aggregate,
            "gradable_answers": gradable,
            "accuracy_percent": round(aggregate["correct"] * 100 / gradable, 1) if gradable else None,
        })
    topic_results.sort(key=lambda item: (item["accuracy_percent"] if item["accuracy_percent"] is not None else 101, item["topic_name"].casefold()))
    return {
        "assessment": _faculty_assessment_payload(db, assessment),
        "student_results": student_results,
        "topic_results": topic_results,
        "method_note": "Accuracy uses verified gradable choice answers only. Written/unverified answers remain review items, not scored errors.",
    }
