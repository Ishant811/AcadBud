from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin
from app.models import Deadline, Program, Question, Subject, Topic, Unit, User
from app.schemas.frequency import PyqFrequencyOut
from app.schemas.subject import SubjectCreate, SubjectOut, SubjectSyllabusOut
from app.services.frequency import calculate_pyq_frequency

router = APIRouter(prefix="/subjects", tags=["Subjects"])


def _get_subject_or_404(db: Session, subject_id: int) -> Subject:
    subject = db.get(Subject, subject_id)
    if subject is None:
        raise HTTPException(status_code=404, detail="Subject not found")
    return subject


@router.get("", response_model=list[SubjectOut])
def list_subjects(program_id: int | None = None, db: Session = Depends(get_db)):
    query = select(Subject).order_by(Subject.id)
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
    db.commit()
    db.refresh(subject)
    return subject


@router.get("/{subject_id}", response_model=SubjectOut)
def get_subject(subject_id: int, db: Session = Depends(get_db)):
    return _get_subject_or_404(db, subject_id)


@router.get("/{subject_id}/syllabus", response_model=SubjectSyllabusOut)
def get_syllabus(subject_id: int, db: Session = Depends(get_db)):
    return _get_subject_or_404(db, subject_id)


@router.get("/{subject_id}/pyq-frequency", response_model=PyqFrequencyOut)
def pyq_frequency(
    subject_id: int,
    years: int = Query(5, ge=1, le=20),
    db: Session = Depends(get_db),
):
    """How often each topic appears in the official papers of the last `years` years."""
    _get_subject_or_404(db, subject_id)
    return calculate_pyq_frequency(db, subject_id, years)


@router.get("/{subject_id}/practice-colleges", response_model=list[str])
def list_practice_colleges(subject_id: int, db: Session = Depends(get_db)):
    """Colleges that have practice questions for this subject (for a filter menu)."""
    _get_subject_or_404(db, subject_id)
    return db.scalars(
        select(Question.college)
        .select_from(Question)
        .join(Topic, Question.topic_id == Topic.id)
        .join(Unit, Topic.unit_id == Unit.id)
        .where(
            Unit.subject_id == subject_id,
            Question.category == "practice",
            Question.college.is_not(None),
        )
        .distinct()
        .order_by(Question.college)
    ).all()


@router.delete("/{subject_id}", status_code=204)
def delete_subject(
    subject_id: int,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    subject = _get_subject_or_404(db, subject_id)
    if subject.units:
        raise HTTPException(
            status_code=409,
            detail="Subject has syllabus data; delete units first",
        )
    if db.scalars(select(Deadline.id).where(Deadline.subject_id == subject_id)).first():
        raise HTTPException(status_code=409, detail="Subject still has deadlines")
    db.delete(subject)
    db.commit()
    return Response(status_code=204)
