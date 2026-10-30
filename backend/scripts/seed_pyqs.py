"""Loads database/seed/pyqs.csv: one row per question.

Columns: subject_code, exam_year, exam_type, question_no, question_text, marks, topic_code
Optional: paper_code, category (pyq or practice, default pyq), college and image.

  image     the file name of a picture placed in database/seed/images/
            (for diagram questions). It is copied into backend/uploads/.

  pyq       official university papers. These are the only ones used for frequency.
  practice  college papers. The college column is required for these.
"""
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.constants import EXAM_TYPES, QUESTION_CATEGORIES
from app.core.config import UPLOAD_DIR
from app.models import Question, Subject, Topic, Unit
from app.services.images import ImageError, save_image
from scripts.csv_utils import SEED_DIR, SeedReport, code_of, load_rows, need, one_of, to_int

REQUIRED = [
    "subject_code",
    "exam_year",
    "exam_type",
    "question_no",
    "question_text",
    "marks",
    "topic_code",
]


def seed_pyqs(session: Session, seed_dir=SEED_DIR, upload_dir=None) -> SeedReport:
    report = SeedReport("pyqs")
    rows = load_rows(report, REQUIRED, seed_dir)
    if rows is None:
        return report

    for row_no, row in rows:
        try:
            subject_code = code_of(row["subject_code"], "subject_code")
            topic_code = code_of(row["topic_code"], "topic_code")
            exam_year = to_int(row["exam_year"], "exam_year", 1990, 2100)
            exam_type = one_of(row["exam_type"], EXAM_TYPES, "exam_type")
            question_no = need(row["question_no"], "question_no")
            paper_code = row.get("paper_code") or None
            text = need(row["question_text"], "question_text").replace("\r\n", "\n").replace("\r", "\n")
            marks = to_int(row["marks"], "marks", 0, 100)
            category = one_of(row.get("category") or "pyq", QUESTION_CATEGORIES, "category")
            college = row.get("college") or None
            if category == "practice":
                need(college or "", "college (required for practice questions)")
            else:
                college = None  # official papers have no college
        except ValueError as error:
            report.problem(row_no, str(error))
            continue

        image_name = None
        if row.get("image"):
            picture = Path(seed_dir) / "images" / row["image"]
            try:
                if not picture.is_file():
                    raise ImageError(f"picture '{row['image']}' not found in database/seed/images")
                image_name = save_image(picture.read_bytes(), upload_dir)
            except ImageError as error:
                report.problem(row_no, str(error))
                continue

        subject = session.scalars(select(Subject).where(Subject.code == subject_code)).first()
        if subject is None:
            report.problem(row_no, f"unknown subject_code '{subject_code}'")
            continue
        topic = session.scalars(select(Topic).where(Topic.code == topic_code)).first()
        if topic is None:
            report.problem(row_no, f"unknown topic_code '{topic_code}' (check syllabus.csv)")
            continue
        if session.get(Unit, topic.unit_id).subject_id != subject.id:
            report.problem(row_no, f"topic_code '{topic_code}' is not a topic of {subject_code}")
            continue

        question = session.scalars(
            select(Question).where(
                Question.topic_id == topic.id,
                Question.exam_year == exam_year,
                Question.exam_type == exam_type,
                Question.question_no == question_no,
                Question.paper_code == paper_code,
                Question.category == category,
                Question.college == college if college else Question.college.is_(None),
            )
        ).first()

        if question is None:
            session.add(
                Question(
                    topic_id=topic.id,
                    exam_year=exam_year,
                    exam_type=exam_type,
                    question_no=question_no,
                    paper_code=paper_code,
                    question_text=text,
                    marks=marks,
                    category=category,
                    college=college,
                    image=image_name,
                )
            )
            session.flush()
            report.added += 1
        elif (
            question.question_text != text
            or question.marks != marks
            or (image_name is not None and question.image != image_name)
        ):
            question.question_text, question.marks = text, marks
            if image_name is not None:
                question.image = image_name
            report.updated += 1
        else:
            report.unchanged += 1

    session.commit()
    return report
