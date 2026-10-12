"""Loads/refreshes every CSV from database/seed/ in an already migrated database.

    python -m scripts.bootstrap

Safe to run as often as you like: rows that already exist are not duplicated,
and rows whose text, marks or date changed in the sheet are updated.
"""
from sqlalchemy.orm import Session

from app import models  # noqa: F401  (loads every table)
from sqlalchemy import inspect

from app.core.database import Base, check_schema, engine
from scripts.csv_utils import SEED_DIR, SeedReport
from scripts.seed_deadlines import seed_datesheet, seed_deadlines
from scripts.seed_programs import seed_programs
from scripts.seed_pyqs import seed_pyqs
from scripts.seed_subjects import seed_subjects
from scripts.seed_syllabus import seed_syllabus

# Order matters: later files refer to rows created by earlier ones.
SEEDERS = [
    seed_programs,
    seed_subjects,
    seed_syllabus,
    seed_pyqs,
    seed_datesheet,
    seed_deadlines,
]


def run_all(session: Session, seed_dir=SEED_DIR) -> list[SeedReport]:
    return [seeder(session, seed_dir) for seeder in SEEDERS]


def bootstrap() -> None:
    """Load/refresh CSV content into an already migrated database.

    Schema changes are exclusively managed by Alembic. This command refuses to
    create or alter tables so a seed import cannot unexpectedly mutate a database.
    """
    inspector = inspect(engine)
    missing = [table.name for table in Base.metadata.sorted_tables if not inspector.has_table(table.name)]
    if missing:
        raise RuntimeError(
            "Database schema is not initialized. From backend/, run `alembic upgrade head`. "
            f"Missing tables: {missing}"
        )
    check_schema(engine)
    with Session(engine) as session:
        reports = run_all(session)

    for report in reports:
        print("  " + report.summary())
    problems = [problem for report in reports for problem in report.problems]
    if problems:
        print("\nThese rows were skipped. Fix them in the sheet and run again:")
        for problem in problems:
            print("  -", problem)
    print("\nBootstrap complete" + (f" with {len(problems)} problem(s)" if problems else ""))


if __name__ == "__main__":
    bootstrap()
