import unittest
import importlib.util
import sys
import types
from fastapi import HTTPException

# This environment cannot download the declared bcrypt dependency. The tests
# below call administrative handlers directly and never hash passwords; provide
# an import-only stub when bcrypt is absent so those authorization paths remain testable.
if importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models import AuditEvent, ClassMembership, College, CollegeAdminGrant, Cohort, FacultyAssignment, PlatformAdmin, Program, Subject, User
from app.routers.admin_scopes import (create_cohort, create_faculty_assignment, create_membership, create_college, search_registered_users, assign_user_membership, grant_platform_admin, revoke_platform_admin, grant_college_admin, revoke_college_admin, list_college_admins)
from app.schemas.admin_scopes import CollegeCreate, CohortCreate, FacultyAssignmentCreate, MembershipCreate


class AdminScopeApiTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.admin = User(email="admin@example.test", password_hash="x")
        self.regular = User(email="student@example.test", password_hash="x")
        self.db.add_all([self.admin, self.regular])
        self.db.flush()
        self.db.add(PlatformAdmin(user_id=self.admin.id))
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_non_platform_admin_cannot_create_college(self):
        with self.assertRaises(HTTPException) as error:
            create_college(CollegeCreate(name="Denied College", slug="denied-college"), self.regular, self.db)
        self.assertEqual(error.exception.status_code, 403)

    def test_admin_can_create_college_and_cohort_with_audit(self):
        college = create_college(CollegeCreate(name="Test College", slug="test-college"), self.admin, self.db)
        cohort = create_cohort(CohortCreate(college_id=college.id, branch="cse", admission_year=2026, graduation_year=2030), self.admin, self.db)
        self.assertEqual(cohort.branch, "CSE")
        actions = set(self.db.scalars(select(AuditEvent.action)))
        self.assertIn("college.created", actions)
        self.assertIn("cohort.created", actions)

    def test_membership_sets_college_and_prevents_second_active_cohort(self):
        college = College(name="Test College", slug="test-college")
        self.db.add(college)
        self.db.flush()
        cohort = Cohort(college_id=college.id, branch="CSE", admission_year=2026)
        self.db.add(cohort)
        self.db.flush()
        membership = create_membership(MembershipCreate(user_id=self.regular.id, cohort_id=cohort.id, role="cr"), self.admin, self.db)
        self.assertEqual(membership.role, "cr")
        self.assertEqual(self.regular.college_id, college.id)
        with self.assertRaises(HTTPException) as error:
            create_membership(MembershipCreate(user_id=self.regular.id, cohort_id=cohort.id, role="student"), self.admin, self.db)
        self.assertEqual(error.exception.status_code, 409)

    def test_admin_user_search_returns_access_scopes_without_secrets(self):
        result = search_registered_users("student@", 100, 0, self.admin, self.db)
        rows = result["items"]
        self.assertEqual(result["total"], 1)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["email"], self.regular.email)
        self.assertNotIn("password_hash", rows[0])
        with self.assertRaises(HTTPException) as error:
            search_registered_users("", 100, 0, self.regular, self.db)
        self.assertEqual(error.exception.status_code, 403)

    def test_admin_can_update_existing_user_membership_role(self):
        college = College(name="Test College", slug="test-college")
        self.db.add(college)
        self.db.flush()
        cohort = Cohort(college_id=college.id, branch="CSE", admission_year=2026)
        self.db.add(cohort)
        self.db.commit()
        body = MembershipCreate(user_id=self.regular.id, cohort_id=cohort.id, role="cr")
        membership = assign_user_membership(self.regular.id, body, self.admin, self.db)
        self.assertEqual(membership.role, "cr")
        body2 = MembershipCreate(user_id=self.regular.id, cohort_id=cohort.id, role="student")
        updated = assign_user_membership(self.regular.id, body2, self.admin, self.db)
        self.assertEqual(updated.id, membership.id)
        self.assertEqual(updated.role, "student")

    def test_admin_cannot_revoke_own_admin_access(self):
        with self.assertRaises(HTTPException) as error:
            revoke_platform_admin(self.admin.id, self.admin, self.db)
        self.assertEqual(error.exception.status_code, 409)
        self.assertIsNotNone(self.db.get(PlatformAdmin, self.admin.id))

    def test_admin_can_grant_platform_admin_with_audit(self):
        grant_platform_admin(self.regular.id, self.admin, self.db)
        self.assertIsNotNone(self.db.get(PlatformAdmin, self.regular.id))
        self.assertTrue(self.db.scalar(select(AuditEvent.id).where(AuditEvent.action == "platform_admin.granted")))

    def test_college_admin_grant_is_scoped_audited_and_does_not_change_legacy_role(self):
        college_a = College(name="College A", slug="college-a")
        college_b = College(name="College B", slug="college-b")
        self.db.add_all([college_a, college_b]); self.db.commit()
        grant_college_admin(college_a.id, self.regular.id, self.admin, self.db)
        self.assertIsNotNone(self.db.get(CollegeAdminGrant, (self.regular.id, college_a.id)))
        self.assertIsNone(self.db.get(CollegeAdminGrant, (self.regular.id, college_b.id)))
        self.assertIsNone(self.db.get(PlatformAdmin, self.regular.id))
        rows = list_college_admins(college_a.id, self.admin, self.db)
        self.assertEqual([row["user_id"] for row in rows], [self.regular.id])
        self.assertTrue(self.db.scalar(select(AuditEvent.id).where(AuditEvent.action == "college_admin.granted")))
        revoke_college_admin(college_a.id, self.regular.id, self.admin, self.db)
        self.assertIsNone(self.db.get(CollegeAdminGrant, (self.regular.id, college_a.id)))
        self.assertTrue(self.db.scalar(select(AuditEvent.id).where(AuditEvent.action == "college_admin.revoked")))

    def test_non_platform_admin_cannot_grant_college_admin(self):
        college = College(name="Denied College", slug="denied-college")
        self.db.add(college); self.db.commit()
        with self.assertRaises(HTTPException) as error:
            grant_college_admin(college.id, self.regular.id, self.regular, self.db)
        self.assertEqual(error.exception.status_code, 403)

    def test_faculty_assignment_is_explicit_and_audited(self):
        college = College(name="Test College", slug="test-college")
        self.db.add(college)
        self.db.flush()
        cohort = Cohort(college_id=college.id, branch="CSE", admission_year=2026)
        program = Program(college="Shared Catalog", branch="CSE", year=1, semester=1)
        self.db.add_all([cohort, program])
        self.db.flush()
        subject = Subject(program_id=program.id, code="TST101", name="Test", type="theory")
        faculty = User(email="faculty@example.test", password_hash="x")
        self.db.add_all([subject, faculty])
        self.db.commit()
        assignment = create_faculty_assignment(FacultyAssignmentCreate(user_id=faculty.id, cohort_id=cohort.id, subject_id=subject.id), self.admin, self.db)
        self.assertEqual(assignment.cohort_id, cohort.id)
        self.assertEqual(assignment.subject_id, subject.id)
        self.assertEqual(faculty.college_id, college.id)
        self.assertTrue(self.db.scalar(select(AuditEvent.id).where(AuditEvent.action == "faculty_assignment.created")))


if __name__ == "__main__":
    unittest.main()
