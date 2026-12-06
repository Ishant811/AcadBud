"""Prepare and review question CSV rows against their target syllabus placements."""
from dataclasses import dataclass
from hashlib import sha256
import json

from pydantic import ValidationError
from sqlalchemy import select

from app.models import (
    CurriculumPackage, Subject, SyllabusVersion, SyllabusVersionSubject,
    SyllabusVersionTopic, SyllabusVersionUnit, Topic, Unit,
)
from app.schemas.question import QuestionCreate
from app.services import questions
from app.services.csv_imports import CsvImportError, csv_integer, parse_csv_rows


MAX_BYTES = 10 * 1024 * 1024
REQUIRED_COLUMNS = {
    "subject_code", "topic_code", "exam_year", "exam_type", "question_no", "question_text", "marks",
}


def parse_upload(file):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise CsvImportError("Upload a .csv file", 415)
    raw = file.file.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise CsvImportError("CSV must be 10 MB or smaller", 413)
    return parse_csv_rows(raw, required=REQUIRED_COLUMNS, max_rows=500), sha256(raw).hexdigest()


def published_targets(db):
    rows = db.execute(
        select(SyllabusVersion.id, SyllabusVersion.code, SyllabusVersion.title, SyllabusVersionSubject.semester)
        .join(SyllabusVersionSubject, SyllabusVersionSubject.syllabus_version_id == SyllabusVersion.id)
        .join(SyllabusVersionUnit, SyllabusVersionUnit.version_subject_id == SyllabusVersionSubject.id)
        .join(SyllabusVersionTopic, SyllabusVersionTopic.version_unit_id == SyllabusVersionUnit.id)
        .where(SyllabusVersion.status == "published")
        .distinct()
        .order_by(SyllabusVersion.id.desc(), SyllabusVersionSubject.semester)
    )
    editions = {}
    for edition_id, code, title, semester in rows:
        edition = editions.setdefault(edition_id, {"id": edition_id, "code": code, "title": title, "semesters": []})
        edition["semesters"].append(semester)
    return list(editions.values())


@dataclass(frozen=True)
class TopicPlacement:
    topic_id: int
    subject_code: str
    subject_name: str
    unit_number: int
    unit_name: str
    topic_code: str
    topic_name: str
    semester: int | None = None


class EditionTopics:
    def __init__(self, db, edition, semester):
        self.edition = edition
        self.semester = semester
        self.by_codes = {}
        package = db.scalar(select(CurriculumPackage).where(CurriculumPackage.syllabus_version_id == edition.id))
        source_codes = {topic_id: code for code, topic_id in package.mappings["topics"].items()} if package else {}
        query = (
            select(SyllabusVersionSubject, SyllabusVersionUnit, SyllabusVersionTopic, Subject, Unit, Topic)
            .select_from(SyllabusVersionSubject)
            .join(SyllabusVersionUnit, SyllabusVersionUnit.version_subject_id == SyllabusVersionSubject.id)
            .join(SyllabusVersionTopic, SyllabusVersionTopic.version_unit_id == SyllabusVersionUnit.id)
            .join(Subject, SyllabusVersionSubject.subject_id == Subject.id)
            .join(Unit, (SyllabusVersionUnit.unit_id == Unit.id) & (Unit.subject_id == Subject.id))
            .join(Topic, (SyllabusVersionTopic.topic_id == Topic.id) & (Topic.unit_id == Unit.id))
            .where(SyllabusVersionSubject.syllabus_version_id == edition.id)
        )
        if semester is not None:
            query = query.where(SyllabusVersionSubject.semester == semester)
        for course, section, entry, subject, unit, topic in db.execute(query):
            placement = TopicPlacement(
                topic.id, course.code_override or subject.code, course.name_override or subject.name,
                section.position, section.title_override or unit.title,
                source_codes.get(topic.id, topic.code), entry.name_override or topic.name, course.semester,
            )
            for code in {placement.subject_code.upper(), subject.code.upper()}:
                for topic_code in {placement.topic_code.upper(), topic.code.upper()}:
                    self.by_codes.setdefault((code, topic_code), []).append(placement)

    def resolve(self, subject_code, topic_code):
        matches = self.by_codes.get((subject_code, topic_code), [])
        if not matches:
            raise ValueError(f"{subject_code} / {topic_code} is outside the selected syllabus edition or semester")
        displayed = [match for match in matches if match.subject_code.upper() == subject_code]
        matches = displayed or matches
        if len(matches) != 1:
            raise ValueError(f"{subject_code} / {topic_code} is ambiguous in this syllabus edition; specify its semester")
        return matches[0]


def scoped_topics(db, edition_id, semester, *, lock=False):
    query = select(SyllabusVersion).where(SyllabusVersion.id == edition_id)
    edition = db.scalar(query.with_for_update() if lock else query)
    if edition is None or edition.status != "published":
        raise CsvImportError("Select a published syllabus edition")
    mapping = EditionTopics(db, edition, semester)
    if not mapping.by_codes:
        raise CsvImportError("The selected syllabus edition has no topics in this semester")
    return mapping


def _resolve_row(db, row, selection, edition_cache):
    subject_code = row["subject_code"].upper()
    topic_code = row["topic_code"].upper()
    edition_code = row.get("curriculum_version")
    semester = csv_integer(row, "semester") if row.get("semester") else None
    if semester is not None and not 1 <= semester <= 12:
        raise ValueError("semester must be between 1 and 12")
    if selection is not None:
        if edition_code and edition_code != selection.edition.code:
            raise ValueError("curriculum_version does not match the selected syllabus edition")
        if semester is not None and semester != selection.semester:
            raise ValueError("semester does not match the selected semester")
        return selection.resolve(subject_code, topic_code)
    if edition_code:
        key = (edition_code, semester)
        if key not in edition_cache:
            edition = db.scalar(select(SyllabusVersion).where(SyllabusVersion.code == edition_code))
            edition_cache[key] = EditionTopics(db, edition, semester) if edition else None
        if edition_cache[key] is None:
            raise ValueError("Unknown curriculum_version")
        return edition_cache[key].resolve(subject_code, topic_code)
    subject = db.scalar(select(Subject).where(Subject.code == subject_code))
    topic = db.scalar(select(Topic).where(Topic.code == topic_code))
    if subject is None:
        raise ValueError(f"Unknown subject_code '{subject_code}'")
    if topic is None:
        raise ValueError(f"Unknown topic_code '{topic_code}'")
    unit = db.get(Unit, topic.unit_id)
    if unit is None or unit.subject_id != subject.id:
        raise ValueError(f"Topic '{topic_code}' does not belong to subject '{subject_code}'")
    return TopicPlacement(topic.id, subject.code, subject.name, unit.number, unit.title, topic.code, topic.name)


def _json_cell(row, name):
    if not row.get(name):
        return None
    parsed = json.loads(row[name])
    if not isinstance(parsed, (list, dict)):
        raise ValueError(f"{name} must contain a JSON array or object")
    return parsed


def _question_values(row, topic_id):
    return QuestionCreate(
        topic_id=topic_id, exam_year=csv_integer(row, "exam_year"), exam_type=row["exam_type"].lower(),
        question_no=row["question_no"], paper_code=row.get("paper_code") or None,
        question_text=row["question_text"], marks=csv_integer(row, "marks"),
        category=row.get("category") or "pyq", is_public=publishes(row),
        college=row.get("college") or None, image=row.get("image") or None,
        question_type=row.get("question_type") or "descriptive", options=_json_cell(row, "options_json"),
        matrix_data=_json_cell(row, "matrix_data_json"), answer_text=row.get("answer_text") or None,
        solution_text=row.get("solution_text") or None,
    ).model_dump()


def publishes(row):
    return row.get("is_public", "").lower() in {"1", "true", "yes"}


def prepare_rows(db, rows, selection=None, *, canonical_only=False):
    edition_cache = {}
    seen = set()
    review = []
    ready = []
    for number, row in enumerate(rows, start=2):
        item = {
            "row": number, "status": "ready", "question_no": row["question_no"][:10],
            "question": row["question_text"][:160], "paper_code": row.get("paper_code", "")[:80],
            "source_subject_code": row.get("source_subject_code", "")[:40],
            "source_session": row.get("source_session", "")[:20], "is_public": publishes(row),
        }
        review.append(item)
        try:
            if canonical_only and (row.get("curriculum_version") or row.get("semester")):
                raise ValueError("Choose syllabus edition mapping for rows with a curriculum_version or semester")
            placement = _resolve_row(db, row, selection, edition_cache)
            item["target"] = vars(placement)
            values = questions._validated(db, _question_values(row, placement.topic_id), None)
            identity = tuple(values[field] for field in questions.QUESTION_IDENTITY_FIELDS)
            if identity in seen:
                item.update(status="duplicate", error="Duplicates an earlier row in this file")
                continue
            seen.add(identity)
            ready.append((number, values))
        except questions.QuestionError as exc:
            item.update(status="duplicate" if exc.status_code == 409 else "error", error=exc.detail)
        except ValidationError as exc:
            item.update(status="error", error="; ".join(
                f"{'.'.join(map(str, issue['loc']))}: {issue['msg']}"
                for issue in exc.errors(include_input=False, include_context=False, include_url=False)
            ))
        except (ValueError, TypeError, KeyError) as exc:
            item.update(status="error", error=str(exc))
    return review, ready


def review_fingerprint(file_digest, selection, review):
    scope = [selection.edition.id, selection.semester] if selection else [None, None]
    report = [file_digest, *scope, review]
    return sha256(json.dumps(report, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
