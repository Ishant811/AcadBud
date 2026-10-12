import unittest

from fastapi import HTTPException
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.core.deps import require_admin
from app.models import (
    ClassMembership,
    Cohort,
    CohortAccessRequest,
    College,
    PlatformAdmin,
    StudentStudyProfile,
    University,
    User,
)
from app.routers.onboarding import (
    decide_cohort_access_request,
    list_cohort_access_requests,
    list_public_colleges,
    list_public_cohorts,
    list_public_universities,
    request_cohort_access,
    save_study_profile,
)
from app.schemas.student_onboarding import CohortAccessDecisionIn, StudentStudyProfileIn


class StudentSelfServiceOnboardingTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)

        self.admin = User(email="admin-self-service@example.com", password_hash="x")
        self.student = User(email="student-self-service@example.com", password_hash="x")
        self.db.add_all([self.admin, self.student])
        self.db.flush()
        self.db.add(PlatformAdmin(user_id=self.admin.id))

        self.university = University(name="Example University", slug="example-university")
        self.db.add(self.university)
        self.db.flush()
        self.college = College(
            name="Example College", slug="example-college", university_id=self.university.id
        )
        self.other_college = College(name="Other College", slug="other-college")
        self.db.add_all([self.college, self.other_college])
        self.db.flush()
        self.cohort = Cohort(
            college_id=self.college.id, branch="CSE", admission_year=2026
        )
        self.other_cohort = Cohort(
            college_id=self.other_college.id, branch="ECE", admission_year=2026
        )
        self.db.add_all([self.cohort, self.other_cohort])
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_public_catalogs_return_discoverable_institutions_and_cohorts(self):
        universities = list_public_universities("Example", self.db)
        colleges = list_public_colleges(self.university.id, "Example", self.db)
        cohorts = list_public_cohorts(self.college.id, self.db)

        self.assertEqual(universities[0]["id"], self.university.id)
        self.assertEqual(colleges[0]["university_id"], self.university.id)
        self.assertEqual(cohorts[0]["id"], self.cohort.id)

    def test_student_can_save_discovery_profile_and_request_access(self):
        saved = save_study_profile(
            StudentStudyProfileIn(
                university_id=self.university.id,
                college_id=self.college.id,
                cohort_id=self.cohort.id,
                setup_complete=True,
            ),
            self.student,
            self.db,
        )
        request = request_cohort_access(self.student, self.db)

        self.assertTrue(saved["setup_complete"])
        self.assertEqual(saved["cohort_id"], self.cohort.id)
        self.assertEqual(request["status"], "pending")
        self.assertIsNone(
            self.db.scalars(
                select(ClassMembership).where(ClassMembership.user_id == self.student.id)
            ).first()
        )

    def test_profile_change_withdraws_request_and_admin_can_filter_it(self):
        save_study_profile(
            StudentStudyProfileIn(college_id=self.college.id, cohort_id=self.cohort.id),
            self.student,
            self.db,
        )
        request_cohort_access(self.student, self.db)
        save_study_profile(
            StudentStudyProfileIn(
                college_id=self.other_college.id, cohort_id=self.other_cohort.id
            ),
            self.student,
            self.db,
        )

        withdrawn = list_cohort_access_requests("withdrawn", self.admin, self.db)
        self.assertEqual(len(withdrawn), 1)
        self.assertEqual(withdrawn[0]["status"], "withdrawn")

    def test_approving_request_preserves_existing_cr_role_for_same_cohort(self):
        save_study_profile(
            StudentStudyProfileIn(college_id=self.college.id, cohort_id=self.cohort.id),
            self.student,
            self.db,
        )
        request_cohort_access(self.student, self.db)
        access_request = self.db.scalars(
            select(CohortAccessRequest).where(
                CohortAccessRequest.user_id == self.student.id
            )
        ).one()
        membership = ClassMembership(
            user_id=self.student.id, cohort_id=self.cohort.id, role="cr", is_active=True
        )
        self.db.add(membership)
        self.db.commit()

        decide_cohort_access_request(
            access_request.id,
            CohortAccessDecisionIn(decision="approved"),
            self.admin,
            self.db,
        )

        self.db.refresh(membership)
        self.assertEqual(membership.role, "cr")

    def test_approving_request_grants_student_membership(self):
        save_study_profile(
            StudentStudyProfileIn(college_id=self.college.id, cohort_id=self.cohort.id),
            self.student,
            self.db,
        )
        request_cohort_access(self.student, self.db)
        access_request = self.db.scalars(
            select(CohortAccessRequest).where(
                CohortAccessRequest.user_id == self.student.id
            )
        ).one()

        result = decide_cohort_access_request(
            access_request.id,
            CohortAccessDecisionIn(decision="approved"),
            self.admin,
            self.db,
        )

        membership = self.db.scalars(
            select(ClassMembership).where(ClassMembership.user_id == self.student.id)
        ).one()
        self.assertEqual(result["status"], "approved")
        self.assertEqual(membership.cohort_id, self.cohort.id)
        self.assertEqual(membership.role, "student")

    def test_non_admin_cannot_list_access_requests(self):
        with self.assertRaises(HTTPException) as error:
            require_admin(self.student, self.db)
        self.assertEqual(error.exception.status_code, 403)


if __name__ == "__main__":
    unittest.main()
