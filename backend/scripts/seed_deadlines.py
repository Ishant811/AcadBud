"""Loads the two kinds of shared deadlines.

database/seed/datesheet.csv   subject_code, exam_type, date   (optional: start_time)
database/seed/deadlines.csv   title, due_date                 (optional: subject_code, notes, type)

Shared deadlines have no owner, so every student sees them. If a date changes in
the sheet, running the import again moves the existing deadline instead of
adding a second one.
"""
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.constants import EXAM_TYPES
from app.models import Deadline, Subject
from scripts.csv_utils import SEED_DIR, SeedReport, code_of, load_rows, need, one_of, to_date

SHARED_TYPES = ("assignment", "exam")


def _find_subject(session: Session, code: str) -> Subject:
    subject = session.scalars(select(Subject).where(Subject.code == code)).first()
    if subject is None:
        raise ValueError(f"unknown subject_code '{code}'")
    return subject


def _upsert_shared(
    session: Session,
    report: SeedReport,
    type_: str,
    title: str,
    subject_id: int | None,
    due: date,
    notes: str | None,
    source: str,
) -> None:
    """Add a shared deadline, or update it if one with the same title already exists."""
    existing = session.scalars(
        select(Deadline).where(
            Deadline.owner_id.is_(None),
            Deadline.type == type_,
            Deadline.title == title,
            Deadline.subject_id == subject_id
            if subject_id is not None
            else Deadline.subject_id.is_(None),
        )
    ).first()
    if existing is None:
        session.add(
            Deadline(
                type=type_,
                title=title,
                subject_id=subject_id,
                due_date=due,
                source=source,
                notes=notes,
                owner_id=None,
            )
        )
        session.flush()
        report.added += 1
    elif existing.due_date != due or existing.notes != notes:
        existing.due_date, existing.notes = due, notes
        report.updated += 1
    else:
        report.unchanged += 1


def seed_datesheet(session: Session, seed_dir=SEED_DIR) -> SeedReport:
    report = SeedReport("datesheet")
    rows = load_rows(report, ["subject_code", "exam_type", "date"], seed_dir)
    if rows is None:
        return report
    for row_no, row in rows:
        try:
            subject = _find_subject(session, code_of(row["subject_code"], "subject_code"))
            exam_type = one_of(row["exam_type"], EXAM_TYPES, "exam_type")
            due = to_date(row["date"], "date")
        except ValueError as error:
            report.problem(row_no, str(error))
            continue
        start = row.get("start_time", "")
        _upsert_shared(
            session,
            report,
            "exam",
            f"{subject.name} {exam_type} exam",
            subject.id,
            due,
            f"Starts at {start}" if start else None,
            "datesheet",
        )
    session.commit()
    return report


def seed_deadlines(session: Session, seed_dir=SEED_DIR) -> SeedReport:
    report = SeedReport("deadlines")
    rows = load_rows(report, ["title", "due_date"], seed_dir)
    if rows is None:
        return report
    for row_no, row in rows:
        try:
            title = need(row["title"], "title")
            due = to_date(row["due_date"], "due_date")
            type_ = one_of(row.get("type") or "assignment", SHARED_TYPES, "type")
            code = row.get("subject_code", "")
            subject_id = _find_subject(session, code_of(code, "subject_code")).id if code else None
        except ValueError as error:
            report.problem(row_no, str(error))
            continue
        _upsert_shared(
            session, report, type_, title, subject_id, due, row.get("notes") or None, "team"
        )
    session.commit()
    return report
