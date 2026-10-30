"""Safety tests for the Alembic baseline and read-only schema validation."""
import os
import subprocess
import sys
import tempfile
from contextlib import closing
import unittest
from pathlib import Path

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models  # noqa: F401
from app.core.database import Base, check_migration_state
from app.models import College, Cohort, CollegeSyllabusSelection, SyllabusVersion
from scripts.verify_schema import compare_schema

BACKEND_DIR = Path(__file__).resolve().parents[1]


class AlembicBaselineTests(unittest.TestCase):
    def test_fresh_database_upgrades_to_baseline_head(self):
        with tempfile.TemporaryDirectory() as folder:
            db_path = Path(folder) / "fresh.db"
            environment = os.environ.copy()
            environment["DATABASE_URL"] = f"sqlite:///{db_path}"
            subprocess.run(
                [sys.executable, "-m", "alembic", "upgrade", "head"],
                cwd=BACKEND_DIR,
                env=environment,
                check=True,
                capture_output=True,
                text=True,
            )
            engine = create_engine(f"sqlite:///{db_path}")
            try:
                self.assertEqual(compare_schema(engine), [])
                inspector = inspect(engine)
                self.assertTrue(inspector.has_table("alembic_version"))
                self.assertTrue(inspector.has_table("auth_identities"))
                user_columns = {column["name"]: column for column in inspector.get_columns("users")}
                self.assertTrue(user_columns["password_hash"]["nullable"])
                self.assertTrue(user_columns["full_name"]["nullable"])
                with engine.connect() as connection:
                    check_migration_state(engine)
                    version = connection.exec_driver_sql(
                        "SELECT version_num FROM alembic_version"
                    ).scalar_one()
                self.assertTrue(version)
            finally:
                engine.dispose()

    def test_legacy_program_and_admin_role_are_preserved_without_guessing(self):
        with tempfile.TemporaryDirectory() as folder:
            db_path = Path(folder) / "legacy.db"
            environment = os.environ.copy()
            environment["DATABASE_URL"] = f"sqlite:///{db_path}"
            subprocess.run(
                [sys.executable, "-m", "alembic", "upgrade", "15c1c8b3244e"],
                cwd=BACKEND_DIR, env=environment, check=True, capture_output=True, text=True,
            )
            import sqlite3
            with closing(sqlite3.connect(db_path)) as connection, connection:
                connection.execute(
                    "INSERT INTO programs (id, college, branch, year, semester) VALUES (7, 'Legacy College', 'CSE', 1, 1)"
                )
                connection.execute(
                    "INSERT INTO users (id, email, password_hash, role) VALUES (9, 'old-admin@example.com', 'hash', 'admin')"
                )
                connection.execute(
                    "INSERT INTO subjects (id, program_id, code, name, type) VALUES (11, 7, 'PHY101', 'Physics', 'theory')"
                )
                connection.execute(
                    "INSERT INTO units (id, subject_id, number, title) VALUES (12, 11, 1, 'Optics')"
                )
                connection.execute(
                    "INSERT INTO topics (id, unit_id, code, name) VALUES (13, 12, 'PHY101-U1-T1', 'Interference')"
                )
                connection.execute(
                    "INSERT INTO deadlines (id, type, title, subject_id, due_date, source, notes, owner_id) "
                    "VALUES (14, 'exam', 'Old date-sheet exam', 11, '2026-11-01', 'datesheet', NULL, NULL)"
                )
                connection.commit()
            subprocess.run(
                [sys.executable, "-m", "alembic", "upgrade", "head"],
                cwd=BACKEND_DIR, env=environment, check=True, capture_output=True, text=True,
            )
            with closing(sqlite3.connect(db_path)) as connection, connection:
                mapping = connection.execute(
                    "SELECT program_id, legacy_college_label, legacy_branch, legacy_year, legacy_semester, review_status "
                    "FROM legacy_program_mappings"
                ).fetchone()
                user = connection.execute(
                    "SELECT id, email, password_hash, role, college_id FROM users WHERE id = 9"
                ).fetchone()
                identity_count = connection.execute("SELECT COUNT(*) FROM auth_identities").fetchone()[0]
                admins = connection.execute("SELECT COUNT(*) FROM platform_admins").fetchone()[0]
                deadline = connection.execute(
                    "SELECT id, publication_status, college_id, cohort_id, created_by_id, approved_by_id "
                    "FROM deadlines WHERE id = 14"
                ).fetchone()
                colleges = connection.execute("SELECT COUNT(*) FROM colleges").fetchone()[0]
            self.assertEqual(mapping, (7, "Legacy College", "CSE", 1, 1, "needs_review"))
            self.assertEqual(user, (9, "old-admin@example.com", "hash", "admin", None))
            self.assertEqual(identity_count, 0)  # migration does not guess/link provider identities
            self.assertEqual(admins, 0)  # no silent privilege escalation from the legacy role
            self.assertEqual(deadline, (14, "legacy", None, None, None, None))
            self.assertEqual(colleges, 0)  # do not infer a college identity from its display label

    def test_only_one_active_syllabus_selection_per_cohort(self):
        engine = create_engine("sqlite://")
        try:
            Base.metadata.create_all(engine)
            with Session(engine) as session:
                college = College(name="Test College", slug="test-college")
                session.add(college)
                session.flush()
                cohort = Cohort(college_id=college.id, branch="CSE", admission_year=2026)
                version = SyllabusVersion(code="AKTU-2026", title="AKTU 2026", academic_year="2026-27")
                session.add_all([cohort, version])
                session.flush()
                session.add(CollegeSyllabusSelection(cohort_id=cohort.id, syllabus_version_id=version.id, is_active=True))
                session.commit()
                session.add(CollegeSyllabusSelection(cohort_id=cohort.id, syllabus_version_id=version.id, is_active=True))
                with self.assertRaises(IntegrityError):
                    session.commit()
                session.rollback()
        finally:
            engine.dispose()

    def test_schema_comparator_reports_missing_tables(self):
        engine = create_engine("sqlite://")
        try:
            Base.metadata.create_all(engine)
            with engine.begin() as connection:
                connection.exec_driver_sql("DROP TABLE deadline_status")
            errors = compare_schema(engine)
            self.assertTrue(any("Missing table: deadline_status" in error for error in errors))
        finally:
            engine.dispose()

    def test_unstamped_database_is_not_considered_migrated(self):
        engine = create_engine("sqlite://")
        try:
            Base.metadata.create_all(engine)
            with self.assertRaisesRegex(RuntimeError, "Alembic revision does not match"):
                check_migration_state(engine)
        finally:
            engine.dispose()


if __name__ == "__main__":
    unittest.main()
