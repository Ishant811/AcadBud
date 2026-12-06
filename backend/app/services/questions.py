"""Adding, changing, listing and deleting questions from the admin screen.

The rules here are the same ones the CSV import follows:
  - a practice question needs a college, an official (pyq) question has none,
  - the same question (topic, year, exam type, paper code, number, category, college) cannot be added twice,
  - a picture must have been uploaded first.
"""
from pathlib import Path

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import UPLOAD_DIR
from app.models import AuditEvent, ExamPaperEntry, Question, Topic, Unit, User
from app.services.images import delete_image_if_unused, image_exists
from app.schemas.question import validate_structured_fields


class QuestionError(Exception):
    """Something is wrong with the request. The router turns this into an HTTP error."""

    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def _college_for(category: str, college: str | None) -> str | None:
    if category == "practice":
        if not college or not college.strip():
            raise QuestionError(422, "college is required for practice questions")
        return college.strip()
    return None  # official papers have no college


def _check_image(image: str | None, upload_dir: Path | None) -> None:
    if image is not None and not image_exists(image, upload_dir):
        raise QuestionError(422, "Picture not found. Upload it first with POST /images")


QUESTION_IDENTITY_FIELDS = (
    "topic_id", "exam_year", "exam_type", "question_no", "paper_code", "category", "college",
)


def _find_duplicate(db: Session, values: dict, exclude_id: int | None = None, source_paper_id: int | None = None) -> Question | None:
    query = select(Question).filter_by(**{field: values[field] for field in QUESTION_IDENTITY_FIELDS})
    if exclude_id is not None:
        query = query.where(Question.id != exclude_id)
    if source_paper_id is not None:
        managed = select(ExamPaperEntry.id).where(ExamPaperEntry.question_id == Question.id)
        query = query.where(or_(~managed.exists(), managed.where(ExamPaperEntry.paper_id == source_paper_id).exists()))
    return db.scalars(query).first()


def _validated(db: Session, values: dict, upload_dir: Path | None, exclude_id: int | None = None, *, source_paper_id: int | None = None) -> dict:
    """Check a full set of question values. Returns them cleaned."""
    if db.get(Topic, values["topic_id"]) is None:
        raise QuestionError(404, "Topic not found")
    values = {
        "paper_code": None,
        "question_type": "descriptive",
        "options": None,
        "answer_text": None,
        "solution_text": None,
        "matrix_data": None,
        "content_blocks": None,
        **values,
    }
    values["paper_code"] = values.get("paper_code") or None
    values = {**values, "college": _college_for(values["category"], values.get("college"))}
    _check_image(values.get("image"), upload_dir)
    try:
        validate_structured_fields(
            values.get("question_type", "descriptive"),
            values.get("options"),
            values.get("matrix_data"),
        )
    except ValueError as exc:
        raise QuestionError(422, str(exc)) from exc
    if _find_duplicate(db, values, exclude_id, source_paper_id) is not None:
        raise QuestionError(
            409,
            "This question already exists (same topic, year, exam type, number and category)",
        )
    return values


def create_question(
    db: Session,
    data: dict,
    upload_dir: Path | None = None,
    created_by_user_id: int | None = None,
    *,
    commit: bool = True,
    source_paper_id: int | None = None,
) -> Question:
    values = _validated(db, {"image": None, "college": None, **data}, upload_dir, source_paper_id=source_paper_id)
    values["created_by_user_id"] = created_by_user_id
    question = Question(**values)
    db.add(question)
    db.flush()  # assign the new question ID before linking its audit event
    actor = db.get(User, created_by_user_id) if created_by_user_id is not None else None
    db.add(AuditEvent(
        actor_user_id=created_by_user_id,
        college_id=actor.college_id if actor else None,
        action="question.created",
        resource_type="question",
        resource_id=str(question.id) if question.id is not None else None,
        event_data={
            "topic_id": question.topic_id,
            "category": question.category,
            "exam_year": question.exam_year,
            "exam_type": question.exam_type,
            "paper_code": question.paper_code,
            "question_no": question.question_no,
        },
    ))
    if commit:
        db.commit()
        db.refresh(question)
    return question


def update_question(
    db: Session, question: Question, changes: dict, upload_dir: Path | None = None,
    updated_by_user_id: int | None = None,
    *, commit: bool = True, source_paper_id: int | None = None,
) -> Question:
    """Apply a partial update. Fields that can never be empty ignore a null."""
    can_be_cleared = ("image", "college", "options", "answer_text", "solution_text", "matrix_data", "content_blocks")
    changes = {k: v for k, v in changes.items() if v is not None or k in can_be_cleared}

    current = {
        "topic_id": question.topic_id,
        "created_by_user_id": question.created_by_user_id,
        "exam_year": question.exam_year,
        "exam_type": question.exam_type,
        "question_no": question.question_no,
        "paper_code": question.paper_code,
        "question_text": question.question_text,
        "marks": question.marks,
        "category": question.category,
        "is_public": question.is_public,
        "college": question.college,
        "image": question.image,
        "question_type": question.question_type or "descriptive",
        "options": question.options,
        "answer_text": question.answer_text,
        "solution_text": question.solution_text,
        "matrix_data": question.matrix_data,
        "content_blocks": question.content_blocks,
    }
    old_image = question.image
    provenance = {"exam_year", "exam_type", "question_no", "paper_code", "marks", "category", "college"}
    if source_paper_id is None and any(k in changes and changes[k] != current[k] for k in provenance):
        if db.scalar(select(ExamPaperEntry.id).where(ExamPaperEntry.question_id == question.id).limit(1)):
            raise QuestionError(409, "Edit printed paper details in the source paper's CSV working copy.")
    values = _validated(db, {**current, **changes}, upload_dir, exclude_id=question.id, source_paper_id=source_paper_id)
    answer_invalidators = {"question_text", "topic_id", "question_type", "options", "answer_text"}
    solution_invalidators = {"question_text", "topic_id", "solution_text"}
    frequency_invalidators = {"question_text", "topic_id", "category", "exam_year", "exam_type", "paper_code"}
    for key, value in values.items():
        setattr(question, key, value)
    if answer_invalidators.intersection(changes):
        question.answer_verified = False
    if solution_invalidators.intersection(changes):
        question.solution_verified = False
    if frequency_invalidators.intersection(changes):
        question.frequency_verified = False
    actor = db.get(User, updated_by_user_id) if updated_by_user_id is not None else None
    db.add(AuditEvent(
        actor_user_id=updated_by_user_id,
        college_id=actor.college_id if actor else None,
        action="question.updated",
        resource_type="question",
        resource_id=str(question.id),
        event_data={"fields": sorted(changes), "topic_id": question.topic_id, "category": question.category},
    ))
    if commit:
        db.commit()
        db.refresh(question)
    if commit and old_image != question.image:
        delete_image_if_unused(db, old_image, upload_dir)
    return question


def delete_question(
    db: Session, question: Question, upload_dir: Path | None = None,
    deleted_by_user_id: int | None = None,
) -> None:
    image = question.image
    if db.scalar(select(ExamPaperEntry.id).where(ExamPaperEntry.question_id == question.id).limit(1)):
        raise QuestionError(409, "This question belongs to a published paper.")
    actor = db.get(User, deleted_by_user_id) if deleted_by_user_id is not None else None
    db.add(AuditEvent(
        actor_user_id=deleted_by_user_id,
        college_id=actor.college_id if actor else None,
        action="question.deleted",
        resource_type="question",
        resource_id=str(question.id),
        event_data={
            "topic_id": question.topic_id,
            "category": question.category,
            "exam_year": question.exam_year,
            "exam_type": question.exam_type,
            "paper_code": question.paper_code,
            "question_no": question.question_no,
        },
    ))
    db.delete(question)
    db.commit()
    delete_image_if_unused(db, image, upload_dir)


def list_questions(
    db: Session,
    subject_id: int | None = None,
    topic_id: int | None = None,
    category: str | None = None,
    exam_year: int | None = None,
    search: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> list[Question]:
    query = select(Question)
    if subject_id is not None:
        query = (
            query.join(Topic, Question.topic_id == Topic.id)
            .join(Unit, Topic.unit_id == Unit.id)
            .where(Unit.subject_id == subject_id)
        )
    if topic_id is not None:
        query = query.where(Question.topic_id == topic_id)
    if category is not None:
        query = query.where(Question.category == category)
    if exam_year is not None:
        query = query.where(Question.exam_year == exam_year)
    if search:
        # The authoring UI describes this as a metadata search, so include the
        # identifiers editors commonly search for as well as the question body.
        pattern = f"%{search}%"
        query = query.where(or_(
            Question.question_text.ilike(pattern),
            Question.question_no.ilike(pattern),
            Question.paper_code.ilike(pattern),
            Question.exam_type.ilike(pattern),
            Question.category.ilike(pattern),
            Question.college.ilike(pattern),
        ))
    query = query.order_by(Question.exam_year.desc(), Question.id.desc()).limit(limit).offset(offset)
    return list(db.scalars(query).all())
