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
from app.models import Question, Topic, Unit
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


def _find_duplicate(db: Session, values: dict, exclude_id: int | None = None) -> Question | None:
    college = values["college"]
    query = select(Question).where(
        Question.topic_id == values["topic_id"],
        Question.exam_year == values["exam_year"],
        Question.exam_type == values["exam_type"],
        Question.question_no == values["question_no"],
        Question.paper_code == values.get("paper_code"),
        Question.category == values["category"],
        Question.college == college if college else Question.college.is_(None),
    )
    if exclude_id is not None:
        query = query.where(Question.id != exclude_id)
    return db.scalars(query).first()


def _validated(db: Session, values: dict, upload_dir: Path | None, exclude_id: int | None = None) -> dict:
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
    if _find_duplicate(db, values, exclude_id) is not None:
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
) -> Question:
    values = _validated(db, {"image": None, "college": None, **data}, upload_dir)
    values["created_by_user_id"] = created_by_user_id
    question = Question(**values)
    db.add(question)
    db.commit()
    db.refresh(question)
    return question


def update_question(
    db: Session, question: Question, changes: dict, upload_dir: Path | None = None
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
    values = _validated(db, {**current, **changes}, upload_dir, exclude_id=question.id)
    for key, value in values.items():
        setattr(question, key, value)
    db.commit()
    db.refresh(question)
    if old_image != question.image:
        delete_image_if_unused(db, old_image, upload_dir)
    return question


def delete_question(db: Session, question: Question, upload_dir: Path | None = None) -> None:
    image = question.image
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
