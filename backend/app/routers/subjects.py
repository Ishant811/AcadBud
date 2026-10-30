from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
import csv
import io

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_optional_current_user
from app.core.deps import require_admin
from app.models import (AuditEvent, Deadline, Program, Question, Subject, Topic, Unit, User, SyllabusVersion, SyllabusVersionSubject)
from app.services.catalogue_access import accessible_subject_ids, accessible_topic_ids
from app.services.syllabus_view import get_authorized_subject_syllabus
from app.schemas.frequency import PyqFrequencyOut
from app.schemas.subject import SubjectCreate, SubjectOut, SubjectSyllabusOut, SubjectUpdate
from app.schemas.unit import UnitCreate, UnitOut
from app.services.frequency import calculate_pyq_frequency

router = APIRouter(prefix="/subjects", tags=["Subjects"])
admin_router = APIRouter(prefix="/admin/curriculum", tags=["Curriculum administration"])


def _get_subject_or_404(db: Session, subject_id: int) -> Subject:
    subject = db.get(Subject, subject_id)
    if subject is None:
        raise HTTPException(status_code=404, detail="Subject not found")
    return subject


def _subject_in_published_syllabus(db: Session, subject_id: int) -> bool:
    return db.scalars(
        select(SyllabusVersionSubject.id)
        .join(SyllabusVersion, SyllabusVersion.id == SyllabusVersionSubject.syllabus_version_id)
        .where(SyllabusVersionSubject.subject_id == subject_id, SyllabusVersion.status == "published")
        .limit(1)
    ).first() is not None




@router.get("", response_model=list[SubjectOut])
def list_subjects(program_id: int | None = None, user: User | None = Depends(get_optional_current_user), db: Session = Depends(get_db)):
    if not isinstance(user, User):
        user = None
    visible_subject_ids = accessible_subject_ids(db, user)
    query = select(Subject).where(Subject.id.in_(visible_subject_ids)).order_by(Subject.id) if visible_subject_ids else select(Subject).where(Subject.id == -1)
    if program_id is not None:
        query = query.where(Subject.program_id == program_id)
    return db.scalars(query).all()


@router.post("", response_model=SubjectOut, status_code=201)
def create_subject(
    body: SubjectCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if db.get(Program, body.program_id) is None:
        raise HTTPException(status_code=404, detail="Program not found")
    existing = db.scalars(select(Subject).where(Subject.code == body.code)).first()
    if existing:
        raise HTTPException(status_code=409, detail="Subject code already exists")
    subject = Subject(
        program_id=body.program_id,
        code=body.code,
        name=body.name,
        type=body.type,
    )
    db.add(subject)
    db.flush()
    db.add(AuditEvent(actor_user_id=_admin.id, action="curriculum.subject_created", resource_type="subject", resource_id=str(subject.id), event_data={"code": subject.code}))
    db.commit()
    db.refresh(subject)
    return subject


@router.patch("/{subject_id}", response_model=SubjectOut)
def update_subject(
    subject_id: int,
    body: SubjectUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    subject = _get_subject_or_404(db, subject_id)
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        return subject
    if _subject_in_published_syllabus(db, subject_id):
        raise HTTPException(status_code=409, detail="This subject is used by a published syllabus. Create a new syllabus version before changing its canonical details.")
    if "program_id" in changes and db.get(Program, changes["program_id"]) is None:
        raise HTTPException(status_code=404, detail="Program not found")
    new_code = changes.get("code")
    if new_code and db.scalars(select(Subject.id).where(Subject.code == new_code, Subject.id != subject_id)).first():
        raise HTTPException(status_code=409, detail="Subject code already exists")
    for key, value in changes.items():
        setattr(subject, key, value.strip() if isinstance(value, str) else value)
    db.add(AuditEvent(actor_user_id=admin.id, action="curriculum.subject_updated", resource_type="subject", resource_id=str(subject.id), event_data={"fields": sorted(changes)}))
    db.commit()
    db.refresh(subject)
    return subject


@router.get("/{subject_id}", response_model=SubjectOut)
def get_subject(subject_id: int, user: User | None = Depends(get_optional_current_user), db: Session = Depends(get_db)):
    if not isinstance(user, User):
        user = None
    if subject_id not in accessible_subject_ids(db, user):
        raise HTTPException(status_code=404, detail="Subject not found")
    return _get_subject_or_404(db, subject_id)


@router.get("/{subject_id}/syllabus", response_model=SubjectSyllabusOut)
def get_syllabus(
    subject_id: int,
    cohort_id: int | None = None,
    user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    if not isinstance(user, User):
        user = None
    payload = get_authorized_subject_syllabus(db, subject_id, user, cohort_id)
    if payload is None:
        raise HTTPException(status_code=404, detail="Subject syllabus not found in your authorized context")
    return payload


@router.post("/{subject_id}/units", response_model=UnitOut, status_code=201)
def create_unit(
    subject_id: int, body: UnitCreate, admin: User = Depends(require_admin), db: Session = Depends(get_db)
):
    subject = _get_subject_or_404(db, subject_id)
    if db.scalars(select(Unit.id).where(Unit.subject_id == subject_id, Unit.number == body.number)).first():
        raise HTTPException(status_code=409, detail="A unit with this number already exists for the subject")
    unit = Unit(subject_id=subject.id, number=body.number, title=body.title.strip())
    db.add(unit)
    db.flush()
    db.add(AuditEvent(actor_user_id=admin.id, action="curriculum.unit_created", resource_type="unit", resource_id=str(unit.id), event_data={"subject_id": subject.id, "number": unit.number}))
    db.commit()
    db.refresh(unit)
    return unit


@router.get("/{subject_id}/pyq-frequency", response_model=PyqFrequencyOut)
def pyq_frequency(
    subject_id: int,
    years: int = Query(5, ge=1, le=20),
    cohort_id: int | None = Query(None, ge=1),
    user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """How often each visible topic appears in accessible official papers."""
    if not isinstance(user, User):
        user = None
    if cohort_id is not None:
        # An explicit cohort scope is resolved through the same authorization
        # contract as the syllabus tree. This also supports faculty who teach
        # in several cohorts without combining their curricular visibility.
        syllabus = get_authorized_subject_syllabus(db, subject_id, user, cohort_id)
        if syllabus is None:
            raise HTTPException(status_code=404, detail="Subject not found in your authorized syllabus scope")
        scoped_ids = {
            topic["id"]
            for unit in syllabus.get("units", [])
            for topic in unit.get("topics", [])
        }
        public_ids, _ = accessible_topic_ids(db, user)
        allowed_ids = public_ids | scoped_ids
        return calculate_pyq_frequency(
            db, subject_id, years,
            allowed_topic_ids=allowed_ids,
            public_topic_ids=public_ids,
            selected_topic_ids=scoped_ids,
        )
    if subject_id not in accessible_subject_ids(db, user):
        raise HTTPException(status_code=404, detail="Subject not found")
    public_ids, selected_ids = accessible_topic_ids(db, user)
    return calculate_pyq_frequency(db, subject_id, years, allowed_topic_ids=public_ids | selected_ids, public_topic_ids=public_ids, selected_topic_ids=selected_ids)


@router.get("/{subject_id}/practice-colleges", response_model=list[str])
def list_practice_colleges(subject_id: int, user: User | None = Depends(get_optional_current_user), db: Session = Depends(get_db)):
    """Colleges that have practice questions for this subject (for a filter menu)."""
    if not isinstance(user, User):
        user = None
    if subject_id not in accessible_subject_ids(db, user):
        raise HTTPException(status_code=404, detail="Subject not found")
    public_ids, selected_ids = accessible_topic_ids(db, user)
    allowed_ids = public_ids | selected_ids
    if not allowed_ids:
        return []
    query = (
        select(Question.college)
        .select_from(Question)
        .join(Topic, Question.topic_id == Topic.id)
        .join(Unit, Topic.unit_id == Unit.id)
        .where(
            Unit.subject_id == subject_id, Topic.id.in_(allowed_ids),
            Question.category == "practice", Question.college.is_not(None),
        )
    )
    if not selected_ids:
        query = query.where(Question.is_public.is_(True))
    elif public_ids:
        from sqlalchemy import or_
        query = query.where(or_(Topic.id.in_(selected_ids), (Topic.id.in_(public_ids) & Question.is_public.is_(True))))
    return db.scalars(query.distinct().order_by(Question.college)).all()


@admin_router.post("/import-csv")
def import_curriculum_csv(
    file: UploadFile = File(...),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Atomically add a flat curriculum CSV. Existing records are never overwritten."""
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=415, detail="Upload a .csv file")
    raw = file.file.read(5 * 1024 * 1024 + 1)
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Curriculum CSV must be 5 MB or smaller")
    try:
        decoded = raw.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(status_code=422, detail="CSV must use UTF-8 encoding") from exc
    reader = csv.DictReader(io.StringIO(decoded, newline=""))
    required = {"college", "branch", "year", "semester", "subject_code", "subject_name", "subject_type", "unit_number", "unit_title", "topic_code", "topic_name"}
    headers = {str(header).strip() for header in (reader.fieldnames or []) if header}
    missing = sorted(required - headers)
    if missing:
        raise HTTPException(status_code=422, detail=f"CSV is missing required columns: {', '.join(missing)}")
    rows = list(reader)
    if not rows:
        raise HTTPException(status_code=422, detail="CSV contains no curriculum rows")
    if len(rows) > 5000:
        raise HTTPException(status_code=413, detail="Import at most 5,000 curriculum rows per file")

    counts = {"programs_created": 0, "subjects_created": 0, "units_created": 0, "topics_created": 0, "rows_processed": len(rows)}
    try:
        for row_number, raw_row in enumerate(rows, start=2):
            row = {(key or "").strip(): (value or "").strip() for key, value in raw_row.items() if key}
            try:
                college, branch = row["college"], row["branch"]
                year, semester, unit_number = int(row["year"]), int(row["semester"]), int(row["unit_number"])
                subject_code, subject_name = row["subject_code"].upper(), row["subject_name"]
                subject_type, unit_title = row["subject_type"].lower(), row["unit_title"]
                topic_code, topic_name = row["topic_code"].upper(), row["topic_name"]
                if not college or not branch or not subject_code or not subject_name or not unit_title or not topic_code or not topic_name:
                    raise ValueError("required values cannot be blank")
                if not 1 <= year <= 5 or not 1 <= semester <= 2 or unit_number < 1:
                    raise ValueError("year must be 1-5, semester 1-2, and unit_number must be positive")
                if subject_type not in {"theory", "lab"}:
                    raise ValueError("subject_type must be theory or lab")
                if len(subject_code) > 20 or len(subject_name) > 100 or len(unit_title) > 100 or len(topic_code) > 30 or len(topic_name) > 150:
                    raise ValueError("one or more values exceed the allowed field length")
                program = db.scalars(select(Program).where(Program.college == college, Program.branch == branch, Program.year == year, Program.semester == semester)).first()
                if program is None:
                    program = Program(college=college, branch=branch, year=year, semester=semester)
                    db.add(program); db.flush(); counts["programs_created"] += 1
                subject = db.scalars(select(Subject).where(Subject.code == subject_code)).first()
                if subject is None:
                    subject = Subject(program_id=program.id, code=subject_code, name=subject_name, type=subject_type)
                    db.add(subject); db.flush(); counts["subjects_created"] += 1
                elif subject.program_id != program.id or subject.name != subject_name or subject.type != subject_type:
                    raise ValueError(f"subject code {subject_code} already exists with different details")
                unit = db.scalars(select(Unit).where(Unit.subject_id == subject.id, Unit.number == unit_number)).first()
                if unit is None:
                    unit = Unit(subject_id=subject.id, number=unit_number, title=unit_title)
                    db.add(unit); db.flush(); counts["units_created"] += 1
                elif unit.title != unit_title:
                    raise ValueError(f"unit {unit_number} for {subject_code} already exists with a different title")
                topic = db.scalars(select(Topic).where(Topic.code == topic_code)).first()
                if topic is None:
                    topic = Topic(unit_id=unit.id, code=topic_code, name=topic_name)
                    db.add(topic); db.flush(); counts["topics_created"] += 1
                elif topic.unit_id != unit.id or topic.name != topic_name:
                    raise ValueError(f"topic code {topic_code} already exists with different details")
            except (KeyError, TypeError, ValueError) as exc:
                raise HTTPException(status_code=422, detail=f"CSV row {row_number}: {exc}") from exc
        db.add(AuditEvent(actor_user_id=admin.id, action="curriculum.csv_imported", resource_type="curriculum", resource_id=None, event_data=counts.copy()))
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"status": "ok", **counts}


@router.delete("/{subject_id}", status_code=204)
def delete_subject(
    subject_id: int,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    subject = _get_subject_or_404(db, subject_id)
    if subject.units:
        raise HTTPException(status_code=409, detail="Subject has syllabus data; remove dependent units/topics first")
    if db.scalars(select(Deadline.id).where(Deadline.subject_id == subject_id)).first():
        raise HTTPException(status_code=409, detail="Subject still has deadlines")
    if db.scalars(select(SyllabusVersionSubject.id).where(SyllabusVersionSubject.subject_id == subject_id)).first():
        raise HTTPException(status_code=409, detail="Subject is referenced by a syllabus version and cannot be deleted")
    db.add(AuditEvent(actor_user_id=_admin.id, action="curriculum.subject_deleted", resource_type="subject", resource_id=str(subject_id), event_data={"code": subject.code}))
    db.delete(subject)
    db.commit()
    return Response(status_code=204)
