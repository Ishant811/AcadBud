"""Loads database/seed/subjects.csv.

Columns: subject_code, subject_name, type (theory or lab).
Optional: college, branch, year, semester. Fill all four to put a subject in a
different program. Leave them empty and the subject goes to the first program.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.constants import SUBJECT_TYPES
from app.models import Program, Subject
from scripts.csv_utils import SEED_DIR, SeedReport, code_of, load_rows, need, one_of, to_int
from scripts.seed_programs import get_or_create_program

REQUIRED = ["subject_code", "subject_name", "type"]
PROGRAM_COLUMNS = ("college", "branch", "year", "semester")


def _program_from_row(session: Session, row: dict) -> Program | None:
    """The program named in the row, or None if the row doesn't name one."""
    given = [row.get(column, "") for column in PROGRAM_COLUMNS]
    if not any(given):
        return None
    if not all(given):
        raise ValueError("college, branch, year and semester must be all filled or all empty")
    college, branch, year, semester = given
    program, _ = get_or_create_program(
        session,
        college,
        branch,
        to_int(year, "year", 1, 5),
        to_int(semester, "semester", 1, 2),
    )
    return program


def seed_subjects(session: Session, seed_dir=SEED_DIR) -> SeedReport:
    report = SeedReport("subjects")
    rows = load_rows(report, REQUIRED, seed_dir)
    if rows is None:
        return report

    default_program = session.scalars(select(Program).order_by(Program.id)).first()

    for row_no, row in rows:
        try:
            code = code_of(row["subject_code"], "subject_code")
            name = need(row["subject_name"], "subject_name")
            kind = one_of(row["type"], SUBJECT_TYPES, "type")
            own_program = _program_from_row(session, row)
        except ValueError as error:
            report.problem(row_no, str(error))
            continue

        subject = session.scalars(select(Subject).where(Subject.code == code)).first()
        if subject is None:
            program = own_program or default_program
            if program is None:
                report.problem(row_no, "no program yet. Add database/seed/program.csv first")
                continue
            session.add(Subject(program_id=program.id, code=code, name=name, type=kind))
            session.flush()
            report.added += 1
            continue

        changed = False
        if subject.name != name or subject.type != kind:
            subject.name, subject.type = name, kind
            changed = True
        if own_program is not None and subject.program_id != own_program.id:
            subject.program_id = own_program.id
            changed = True
        if changed:
            report.updated += 1
        else:
            report.unchanged += 1

    session.commit()
    return report
