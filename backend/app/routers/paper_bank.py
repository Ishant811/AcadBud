"""Source papers, CSV working copies and permission-scoped student browsing."""
import hashlib
import json
import re
from collections import Counter
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, ValidationError
from sqlalchemy import case, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, defer

from app.core.constants import EXAM_TYPES, pattern_of
from app.core.database import get_db
from app.core.config import get_image_url
from app.core.deps import get_optional_current_user, require_question_editor
from app.models import (Bookmark, ExamPaper, ExamPaperEntry, Question, Subject, SyllabusVersion,
                        SyllabusVersionSubject, SyllabusVersionUnit, SyllabusVersionTopic, Topic, Unit, User)
from app.schemas.question import QuestionPublicOut
from app.services import question_csv, questions
from app.services.authorization import is_platform_admin
from app.services.catalogue_access import accessible_questions_query, get_student_subject_context, selected_college_name, syllabus_visible_topic_ids
from app.services.csv_imports import CsvImportError, parse_csv_rows
from app.services.upload_limits import enforce_upload_limit

router = APIRouter(prefix="/paper-bank", tags=["Question bank"])
Editor = Depends(require_question_editor)
Database = Depends(get_db)


class PaperInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    issuer: str = Field(min_length=1, max_length=100)
    title: str = Field(min_length=1, max_length=160)
    subject_code: str = Field(min_length=1, max_length=40)
    session: str = Field(min_length=1, max_length=24)
    paper_code: str = Field(min_length=1, max_length=80)
    exam_year: int = Field(ge=1990, le=2100)
    total_parts: int | None = Field(default=None, ge=1, le=10000)
    exam_type: str = Field(pattern=pattern_of(EXAM_TYPES))
    source_url: HttpUrl | None = None


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def summary(paper):
    return {name: getattr(paper, name) for name in (
        "id", "issuer", "title", "subject_code", "session", "paper_code",
        "exam_year", "exam_type", "source_url", "revision", "total_parts",
    )}


def working_paper(db, editor, paper_id, revision=None):
    query = select(ExamPaper).where(ExamPaper.id == paper_id)
    if not is_platform_admin(db, editor.id):
        query = query.where(ExamPaper.owner_id == editor.id)
    paper = db.scalar(query.with_for_update().execution_options(populate_existing=True) if revision is not None else query)
    if paper is None:
        raise HTTPException(404, "Paper not found")
    if revision is not None and paper.revision != revision:
        raise HTTPException(409, "This paper changed. Reopen it before continuing.")
    return paper


@router.get("/studio")
def studio(editor: User = Editor, db: Session = Database):
    query = select(ExamPaper).options(defer(ExamPaper.draft))
    if not is_platform_admin(db, editor.id):
        query = query.where(ExamPaper.owner_id == editor.id)
    return [summary(p) for p in db.scalars(query.order_by(ExamPaper.id.desc()))]


@router.post("/studio", status_code=201)
def create_paper(body: PaperInput, editor: User = Editor, db: Session = Database):
    data = body.model_dump(exclude={"source_url"})
    identity = [data[k].casefold() for k in ("issuer", "subject_code", "session", "exam_type", "paper_code")]
    url = str(body.source_url or "")
    if len(url) > 1000:
        raise HTTPException(422, "Source URL is too long")
    paper = ExamPaper(**data, source_url=url, owner_id=editor.id, identity=digest(identity))
    db.add(paper)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "This source paper is already registered.") from exc
    return summary(paper)


def review_rows(db, paper, rows):
    entries = {e.reference: e for e in db.scalars(select(ExamPaperEntry).where(ExamPaperEntry.paper_id == paper.id))}
    refs = [re.sub(r"\s+", "", row["question_no"]).casefold() for row in rows]
    counts = Counter(refs)
    cache = {}
    published_codes = set(db.scalars(select(SyllabusVersion.code).where(SyllabusVersion.status == "published")))
    report = []
    for index, row in enumerate(rows, 1):
        reference = re.sub(r"\s+", "", row["question_no"]).casefold()
        item = {"row": index + 1, "reference": reference, "text": row["question_text"], "status": "ready"}
        report.append(item)
        try:
            if not reference or len(row["question_no"]) > 10 or counts[reference] != 1:
                raise ValueError("Supply a unique printed reference of up to 10 characters")
            entry = entries.get(reference)
            question = db.get(Question, entry.question_id) if entry and entry.question_id else None
            meta = {"section": row.get("section", ""), "choice_group": row.get("choice_group", ""),
                    "translation": row.get("translation") or None, "image_description": row.get("image_description") or None,
                    "printed_reference": row["question_no"], "marks": int(row["marks"]),
                    "position": int(row.get("position") or index)}
            if not 0 <= meta["marks"] <= 100:
                raise ValueError("Marks must be between 0 and 100")
            if row.get("mapping_status", "") not in ("", "mapped", "outside"):
                raise ValueError("mapping_status must be mapped or outside")
            if row.get("requires_image", "").lower() in ("yes", "true", "1") and not row.get("image"):
                raise ValueError("This part requires a diagram. Supply its uploaded filename.")
            if any(len(meta[k]) > 100 for k in ("section", "choice_group")) or meta["position"] < 1 or meta["position"] > 10000:
                raise ValueError("Check the printed position (1–10000), section and choice group (100 characters)")
            item["meta"] = meta
            if row.get("mapping_status") == "outside":
                if question:
                    raise ValueError("This part is already published with a syllabus mapping")
                item["status"] = "outside"
            else:
                if row.get("curriculum_version") and row["curriculum_version"] not in published_codes:
                    raise ValueError("Use a published syllabus edition")
                if row.get("semester") and not row.get("curriculum_version"):
                    raise ValueError("Supply curriculum_version for semester-specific codes")
                placement = question_csv._resolve_row(db, row, None, cache)
                item["target"] = vars(placement)
                text = "\n\n".join(filter(None, (row.get("shared_stem"), row["question_text"])))
                if not row["question_text"]:
                    raise ValueError("Question text is required")
                fields = {**row, "question_text": text, "exam_year": paper.exam_year, "exam_type": paper.exam_type,
                          "paper_code": paper.paper_code, "category": "pyq", "is_public": ""}
                values = question_csv._question_values(fields, placement.topic_id)
                link = row.get("existing_question_id", "")
                if link and not re.fullmatch(r"[1-9][0-9]{0,17}", link):
                    raise ValueError("existing_question_id must be a positive question ID")
                linked_id = int(link) if link else None
                if linked_id and entry and entry.question_id != linked_id:
                    raise ValueError("The printed reference already links to a different question")
                if linked_id:
                    linked = db.get(Question, linked_id)
                    if not linked or linked.category != "pyq":
                        raise ValueError("Choose an existing official question")
                    if any(e.question_id == linked_id and e.reference != reference for e in entries.values()):
                        raise ValueError("This question already has a printed reference in the paper")
                    for field in ("topic_id", "question_text", "question_type", "matrix_data", "image", "options"):
                        if getattr(linked, field) != values[field]:
                            raise ValueError("Linked question content and topic must match the reviewed row")
                    item["link_id"] = linked_id
                    question = linked
                    for field in ("paper_code", "exam_year", "exam_type", "question_no", "marks"):
                        values[field] = getattr(linked, field)
                elif entry and question and (question.paper_code != paper.paper_code or
                        db.scalar(select(ExamPaperEntry.id).where(
                        ExamPaperEntry.question_id == question.id, ExamPaperEntry.id != entry.id).limit(1))):
                    raise ValueError("Shared question. Supply existing_question_id to confirm its current content.")
                # Visibility and manually maintained solutions stay under their existing editor controls.
                for field in ("is_public", "content_blocks"):
                    values.pop(field)
                for field in ("answer_text", "solution_text"):
                    if not row.get(field) or linked_id:
                        values.pop(field)
                values = {k: v for k, v in values.items() if k != "college"}
                questions._validated(db, values, None, exclude_id=question.id if question else None, source_paper_id=paper.id)
                item["values"] = values
                item["preview"] = {k: values.get(k) for k in ("question_text", "options", "matrix_data")}
                item["preview"]["image_url"] = get_image_url(values.get("image"))
                if question:
                    item["baseline"] = digest({k: getattr(question, k) for k in values})
                    item["status"] = "changed" if entry else "ready"
                    item["changes"] = {k: {"from": getattr(question,k), "to": v} for k,v in values.items()
                                       if getattr(question,k) != v}
            if entry and all(getattr(entry, k) == v for k, v in meta.items()):
                if question and entry.question_id == question.id and all(getattr(question, k) == v for k, v in item["values"].items()):
                    item["status"] = "unchanged"
                elif not question and item["status"] == "outside":
                    item["status"] = "unchanged"
        except (ValidationError, ValueError, TypeError, questions.QuestionError) as exc:
            item.update(status="error", error=exc.detail if isinstance(exc, questions.QuestionError) else str(exc))
    return report


def review_response(paper, report):
    return {**summary(paper), "fingerprint": digest(report),
            "rows": [{k: v for k, v in row.items() if k not in ("baseline", "values")} for row in report]}


@router.get("/studio/{paper_id}")
def read_draft(paper_id: int, editor: User = Editor, db: Session = Database):
    paper = working_paper(db, editor, paper_id)
    return review_response(paper, review_rows(db, paper, paper.draft or []))


def permitted(db, user, subject_id=None):
    query = accessible_questions_query(db, user).join(Topic, Topic.id == Question.topic_id).join(Unit, Unit.id == Topic.unit_id)
    college = selected_college_name(db, user)
    allowed = [Question.category != "practice", Question.is_public.is_(True)]
    if college:
        allowed.append(Question.college == college)
    query = query.where(or_(*allowed))
    return query.where(Unit.subject_id == subject_id) if subject_id is not None else query


@router.get("/picker")
def picker(subject_id: list[int] = Query(), include_topics: bool = False,
           user=Depends(get_optional_current_user), db: Session = Database):
    counts = (permitted(db, user)
              .outerjoin(ExamPaperEntry, ExamPaperEntry.question_id == Question.id)
              .where(Unit.subject_id.in_(subject_id))
              .with_only_columns(Unit.subject_id, func.count(Question.id.distinct()).label("questions"),
                                 func.count(ExamPaperEntry.paper_id.distinct()).label("papers"))
              .group_by(Unit.subject_id))
    topics = []
    if include_topics:
        rows = (select(Topic.id, Topic.name, Topic.code, Unit.id.label("unit_id"),
                       Unit.title.label("unit_title"), Unit.number.label("unit_number"), Unit.subject_id)
                .join(Unit, Unit.id == Topic.unit_id)
                .where(Unit.subject_id.in_(subject_id), Topic.id.in_(syllabus_visible_topic_ids(db, user)))
                .order_by(Unit.subject_id, Unit.number, Topic.id))
        topics = db.execute(rows).mappings().all()
    return {"counts": db.execute(counts).mappings().all(), "topics": topics}


@router.get("/papers")
def list_published(subject_id: int, user=Depends(get_optional_current_user), db: Session = Database):
    ids = permitted(db, user, subject_id).with_only_columns(Question.id)
    query = (select(ExamPaper, func.count(ExamPaperEntry.id)).options(defer(ExamPaper.draft)).join(ExamPaperEntry)
             .where(ExamPaperEntry.question_id.in_(ids)).group_by(ExamPaper.id)
             .order_by(ExamPaper.exam_year.desc(), ExamPaper.session.desc(), ExamPaper.id))
    papers = db.execute(query).all()
    paper_ids = [p.id for p, _count in papers]
    reviewed = (select(ExamPaperEntry.paper_id, func.count(ExamPaperEntry.id))
                .where(ExamPaperEntry.paper_id.in_(paper_ids)).group_by(ExamPaperEntry.paper_id))
    counts = dict(db.execute(reviewed).all())
    return [{**summary(paper), "mapped": count, "reviewed": counts[paper.id]} for paper, count in papers]


@router.get("/papers/{paper_id}/outline")
def outline(paper_id: int, subject_id: int, user=Depends(get_optional_current_user), db: Session = Database):
    allowed = permitted(db, user, subject_id).with_only_columns(Question.id)
    visible = set(db.scalars(select(ExamPaperEntry.id).where(
        ExamPaperEntry.paper_id == paper_id, ExamPaperEntry.question_id.in_(allowed))))
    if not visible:
        raise HTTPException(404, "Paper not available in this subject")
    rows = db.scalars(select(ExamPaperEntry).where(ExamPaperEntry.paper_id == paper_id)
                      .order_by(ExamPaperEntry.position, ExamPaperEntry.id))
    return [{"reference": r.printed_reference, "section": r.section, "choice_group": r.choice_group,
             "available": r.id in visible} for r in rows]


@router.get("/browse")
def browse(subject_id: int, unit_id: int | None = None, topic_id: int | None = None,
           paper_id: int | None = None, marks: int | None = None, year: int | None = None,
           category: Literal["pyq", "practice"] = "pyq", saved: bool = False,
           search: str = Query("", max_length=250), order: Literal["syllabus", "newest", "oldest", "marks", "paper", "saved"] = "syllabus",
           offset: int = Query(0, ge=0), limit: int = Query(25, ge=1, le=100),
           user=Depends(get_optional_current_user), db: Session = Database):
    query = permitted(db, user, subject_id).join(Subject, Subject.id == Unit.subject_id).where(Question.category == category)
    if paper_id is None:
        first_entry = (select(func.min(ExamPaperEntry.id)).where(ExamPaperEntry.question_id == Question.id)
                       .correlate(Question).scalar_subquery())
        query = query.outerjoin(ExamPaperEntry, ExamPaperEntry.id == first_entry).outerjoin(ExamPaper)
    else:
        query = query.join(ExamPaperEntry, ExamPaperEntry.question_id == Question.id).join(ExamPaper)
    if paper_id is not None:
        query = query.where(ExamPaperEntry.paper_id == paper_id)
    for column, value in ((Question.topic_id, topic_id), (ExamPaperEntry.marks if paper_id else Question.marks, marks),
                          (ExamPaper.exam_year if paper_id else Question.exam_year, year), (Unit.id, unit_id)):
        if value is not None:
            query = query.where(column == value)
    if saved:
        if user is None:
            return {"total": 0, "items": []}
        query = query.join(Bookmark, Bookmark.question_id == Question.id).where(Bookmark.user_id == user.id)
    sorting = []
    if search.strip():
        term = search.strip().lower()
        columns = (Question.question_text, Question.paper_code, Question.question_no, Topic.name, Topic.code,
                   Subject.code, ExamPaper.subject_code, ExamPaper.paper_code, ExamPaperEntry.printed_reference)
        exact = [func.lower(col) == term for col in columns[1:]]
        if re.fullmatch(r"q\s*\d[\w().-]*", term):
            bare = term[1:].strip()
            exact.extend([func.lower(Question.question_no) == bare, ExamPaperEntry.reference == bare])
        query = query.where(or_(*exact, *(func.lower(col).contains(term, autoescape=True) for col in columns)))
        sorting.append(case((or_(*exact), 0), else_=1))
    if paper_id is not None or order == "paper":
        sorting.extend([ExamPaperEntry.position, ExamPaperEntry.id])
    elif order == "syllabus":
        context = get_student_subject_context(db, user)
        if context:
            placement = (select(SyllabusVersionTopic.topic_id.label("topic"), SyllabusVersionUnit.position.label("unit_order"),
                                SyllabusVersionTopic.position.label("topic_order"))
                         .join(SyllabusVersionUnit, SyllabusVersionTopic.version_unit_id == SyllabusVersionUnit.id)
                         .join(SyllabusVersionSubject, SyllabusVersionUnit.version_subject_id == SyllabusVersionSubject.id)
                         .where(SyllabusVersionSubject.syllabus_version_id == context["version"].id,
                                SyllabusVersionSubject.subject_id == subject_id,
                                SyllabusVersionSubject.semester == context["semester"]).subquery())
            query = query.outerjoin(placement, placement.c.topic == Question.topic_id)
            sorting.extend([placement.c.unit_order.asc().nulls_last(), placement.c.topic_order.asc().nulls_last()])
        sorting.extend([Unit.number, Topic.id])
    elif order == "marks":
        sorting.append(Question.marks.desc())
    elif order == "saved" and saved:
        sorting.append(Bookmark.created_at.desc())
    sorting.extend([Question.exam_year.asc() if order == "oldest" else Question.exam_year.desc(), Question.id])
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.execute(query.add_columns(ExamPaperEntry, Topic.name).order_by(*sorting).offset(offset).limit(limit))
    source = db.execute(select(ExamPaper.exam_year, ExamPaper.exam_type, ExamPaper.paper_code)
                        .where(ExamPaper.id == paper_id)).first() if paper_id is not None else None
    items = []
    for question, entry, topic_name in rows:
        item = QuestionPublicOut.model_validate(question).model_dump()
        item.update(topic_name=topic_name)
        if source is not None:
            item.update(marks=entry.marks, exam_year=source.exam_year, exam_type=source.exam_type,
                        question_no=entry.printed_reference, paper_code=source.paper_code)
        if entry:
            item.update(section=entry.section, choice_group=entry.choice_group, translation=entry.translation,
                        image_description=entry.image_description)
        items.append(item)
    return {"items": items, "total": total}


@router.post("/studio/{paper_id}/csv")
def stage(paper_id: int, revision: int, request: Request, file: UploadFile = File(...),
          editor: User = Editor, db: Session = Database):
    enforce_upload_limit(db, request, editor.id, kind="question_csv_preview")
    paper = working_paper(db, editor, paper_id, revision)
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(415, "Choose a CSV file")
    raw = file.file.read(question_csv.MAX_BYTES + 1)
    if len(raw) > question_csv.MAX_BYTES:
        raise HTTPException(413, "CSV exceeds 10 MB")
    try:
        rows = parse_csv_rows(raw, required={"subject_code", "topic_code", "question_no", "question_text", "marks"}, max_rows=500)
    except CsvImportError as exc:
        raise HTTPException(exc.status_code, exc.detail) from exc
    report = review_rows(db, paper, rows)
    paper.draft = rows
    paper.revision += 1
    db.commit()
    return review_response(paper, report)


class Publication(BaseModel):
    revision: int
    fingerprint: str = Field(pattern=r"^[a-f0-9]{64}$")
    rows: list[int] = Field(min_length=1, max_length=500)


@router.post("/studio/{paper_id}/publish")
def publish(paper_id: int, body: Publication, editor: User = Editor, db: Session = Database):
    paper = working_paper(db, editor, paper_id, body.revision)
    rows = paper.draft or []
    # A working copy can refer to questions edited from another paper or the manual editor.
    # Lock in one order before checking the review the user actually approved.
    question_ids = set(db.scalars(select(ExamPaperEntry.question_id).where(
        ExamPaperEntry.paper_id == paper_id, ExamPaperEntry.question_id.is_not(None))))
    for number in body.rows:
        if 2 <= number <= len(rows) + 1:
            link = rows[number - 2].get("existing_question_id", "")
            if link.isascii() and link.isdigit() and len(link) <= 18:
                question_ids.add(int(link))
    if question_ids:
        db.scalars(select(Question).where(Question.id.in_(question_ids)).order_by(Question.id)
                   .with_for_update().execution_options(populate_existing=True)).all()
    report = review_rows(db, paper, rows)
    if digest(report) != body.fingerprint:
        raise HTTPException(409, "Mappings or questions changed. Review the draft again.")
    selected = [r for r in report if r["row"] in body.rows]
    if len(selected) != len(body.rows) or any(r["status"] not in ("ready", "outside", "changed") for r in selected):
        raise HTTPException(422, "Select reviewed, publishable rows")
    if paper.total_parts:
        existing = set(db.scalars(select(ExamPaperEntry.reference).where(ExamPaperEntry.paper_id == paper_id)))
        if len(existing.union(r["reference"] for r in selected)) > paper.total_parts:
            raise HTTPException(422, "The reviewed references exceed the paper's printed part count")
    try:
        for item in selected:
            entry = db.scalar(select(ExamPaperEntry).where(
                ExamPaperEntry.paper_id == paper_id, ExamPaperEntry.reference == item["reference"]))
            if entry is None:
                entry = ExamPaperEntry(paper_id=paper_id, reference=item["reference"])
                db.add(entry)
            for key, value in item["meta"].items():
                setattr(entry, key, value)
            values = item.get("values")
            if item.get("link_id"):
                entry.question_id = item["link_id"]
            elif values and entry.question_id:
                question = db.get(Question, entry.question_id)
                if digest({k: getattr(question, k) for k in values}) != item["baseline"]:
                    raise HTTPException(409, "The published question changed. Review again.")
                changes = {k: v for k, v in values.items() if getattr(question, k) != v}
                if changes:
                    if question.created_by_user_id != editor.id and not is_platform_admin(db, editor.id):
                        raise HTTPException(403, "Only the author or a platform admin can change this shared question")
                    questions.update_question(db, question, changes, updated_by_user_id=editor.id, commit=False, source_paper_id=paper.id)
            elif values:
                entry.question_id = questions.create_question(db, values, created_by_user_id=editor.id, commit=False, source_paper_id=paper.id).id
        paper.revision += 1
        db.commit()
    except (IntegrityError, questions.QuestionError) as exc:
        db.rollback()
        raise HTTPException(409, "The paper conflicts with an existing question. Review again.") from exc
    return review_response(paper, review_rows(db, paper, paper.draft or []))
