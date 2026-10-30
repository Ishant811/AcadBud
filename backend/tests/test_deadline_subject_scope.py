import importlib.util
import sys
import types
import unittest
from datetime import date

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

if "bcrypt" not in sys.modules and importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from app.core.database import Base
from app.models import College, Cohort, FacultyAssignment, PlatformAdmin, Program, Subject, User
from app.routers.deadlines import create_deadline
from app.schemas.deadline import DeadlineCreate


class DeadlineSubjectScopeTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.college = College(name="Scope College", slug="scope-college")
        self.db.add(self.college)
        self.db.flush()
        self.cohort = Cohort(college_id=self.college.id, branch="CSE", admission_year=2026)
        self.db.add(self.cohort)
        self.db.flush()
        self.program = Program(college="Scope College", branch="CSE", year=1, semester=1)
        self.db.add(self.program)
        self.db.flush()
        self.subject = Subject(program_id=self.program.id, code="SCOPE101", name="Scope Subject", type="theory")
        self.db.add(self.subject)
        self.student = User(email="student@scope.test", password_hash="x", college_id=self.college.id)
        self.faculty = User(email="faculty@scope.test", password_hash="x", college_id=self.college.id)
        self.admin = User(email="admin@scope.test", password_hash="x", college_id=self.college.id)
        self.db.add_all([self.student, self.faculty, self.admin])
        self.db.flush()
        self.db.add_all([
            FacultyAssignment(user_id=self.faculty.id, cohort_id=self.cohort.id, subject_id=self.subject.id, is_active=True),
            PlatformAdmin(user_id=self.admin.id),
        ])
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_student_cannot_attach_personal_deadline_to_unselected_subject(self):
        body = DeadlineCreate(type="assignment", title="Out of scope", subject_id=self.subject.id, due_date=date(2026, 11, 1))
        with self.assertRaises(HTTPException) as error:
            create_deadline(body, self.student, self.db)
        self.assertEqual(error.exception.status_code, 404)

    def test_assigned_faculty_can_use_assigned_subject_for_personal_deadline(self):
        body = DeadlineCreate(type="assignment", title="Prepare lecture", subject_id=self.subject.id, due_date=date(2026, 11, 1))
        result = create_deadline(body, self.faculty, self.db)
        self.assertEqual(result["subject_id"], self.subject.id)
        self.assertEqual(result["owner_id"], self.faculty.id)

    def test_platform_admin_can_use_catalogue_subject_without_student_selection(self):
        body = DeadlineCreate(type="assignment", title="Admin test", subject_id=self.subject.id, due_date=date(2026, 11, 1))
        result = create_deadline(body, self.admin, self.db)
        self.assertEqual(result["subject_id"], self.subject.id)


if __name__ == "__main__":
    unittest.main()
