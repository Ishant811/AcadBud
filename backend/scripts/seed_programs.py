"""Loads database/seed/program.csv: the class(es) the app is filled for."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Program
from scripts.csv_utils import SEED_DIR, SeedReport, load_rows, need, to_int

REQUIRED = ["college", "branch", "year", "semester"]


def get_or_create_program(
    session: Session, college: str, branch: str, year: int, semester: int
) -> tuple[Program, bool]:
    """Find the program, or create it. Returns (program, was_created)."""
    program = session.scalars(
        select(Program).where(
            Program.college == college,
            Program.branch == branch,
            Program.year == year,
            Program.semester == semester,
        )
    ).first()
    if program is not None:
        return program, False
    program = Program(college=college, branch=branch, year=year, semester=semester)
    session.add(program)
    session.flush()
    return program, True


def seed_programs(session: Session, seed_dir=SEED_DIR) -> SeedReport:
    report = SeedReport("program")
    rows = load_rows(report, REQUIRED, seed_dir)
    if rows is None:
        return report
    for row_no, row in rows:
        try:
            college = need(row["college"], "college")
            branch = need(row["branch"], "branch")
            year = to_int(row["year"], "year", 1, 5)
            semester = to_int(row["semester"], "semester", 1, 2)
        except ValueError as error:
            report.problem(row_no, str(error))
            continue
        _, created = get_or_create_program(session, college, branch, year, semester)
        if created:
            report.added += 1
        else:
            report.unchanged += 1
    session.commit()
    return report
