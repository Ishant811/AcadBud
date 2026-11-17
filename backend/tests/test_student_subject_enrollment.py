import unittest
import importlib.util
import sys
import types

from fastapi import HTTPException
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

if "bcrypt" not in sys.modules and importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from app.core.database import Base
from app.models import (
    ClassMembership, College, CollegeSyllabusSelection, Cohort, PlatformAdmin,
    Progress, Program, Question, SemesterOffering, StudentStudyProfile,
    StudentSubjectEnrollment, Subject, SyllabusVersion, SyllabusVersionSubject,
    SyllabusVersionTopic, SyllabusVersionUnit, Topic, Unit, User,
)
from app.routers.onboarding import get_my_subject_options, update_my_subject_enrollments
from app.schemas.student_onboarding import StudentSubjectEnrollmentUpdate
from app.services.catalogue_access import (
    accessible_subject_ids, question_is_accessible, selected_student_topic_ids,
)
from app.services.syllabus_view import get_authorized_subject_syllabus


class StudentSubjectEnrollmentTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)

        self.college = College(name="Enrollment College", slug="enrollment-college")
        self.db.add(self.college)
        self.db.flush()
        self.cohort = Cohort(college_id=self.college.id, branch="CSE", admission_year=2026)
        self.student = User(email="enrollee@example.test", password_hash="x", college_id=self.college.id)
        self.admin = User(email="admin-enrollment@example.test", password_hash="x")
        self.db.add_all([self.cohort, self.student, self.admin])
        self.db.flush()

        self.db.add_all([
            ClassMembership(user_id=self.student.id, cohort_id=self.cohort.id, role="student", is_active=True),
            PlatformAdmin(user_id=self.admin.id),
        ])
        self.offering = SemesterOffering(
            cohort_id=self.cohort.id, semester=1, academic_year="2026-2027", is_active=True,
        )
        self.db.add(self.offering)
        self.profile = StudentStudyProfile(
            user_id=self.student.id, college_id=self.college.id,
            cohort_id=self.cohort.id, semester=1, setup_complete=True,
        )
        self.db.add(self.profile)

        program = Program(college="Shared Catalog", branch="CSE", year=1, semester=1)
        self.db.add(program)
        self.db.flush()
        self.subject1 = Subject(program_id=program.id, code="AAS101E", name="Quantum Physics and Applications", type="theory")
        self.subject2 = Subject(program_id=program.id, code="AAS102D", name="Applied Chemistry for Smart Systems", type="theory")
        self.subject_sem2 = Subject(program_id=program.id, code="AAS201E", name="Applied Physics", type="theory")
        self.db.add_all([self.subject1, self.subject2, self.subject_sem2])
        self.db.flush()

        self.unit1 = Unit(subject_id=self.subject1.id, number=1, title="Mechanics")
        self.unit2 = Unit(subject_id=self.subject2.id, number=1, title="Atomic Structure")
        self.unit3 = Unit(subject_id=self.subject_sem2.id, number=1, title="Optics")
        self.db.add_all([self.unit1, self.unit2, self.unit3])
        self.db.flush()
        self.topic1 = Topic(unit_id=self.unit1.id, code="AAS101E-U1-T1", name="Newton's laws")
        self.topic2 = Topic(unit_id=self.unit2.id, code="AAS102D-U1-T1", name="Atomic models")
        self.topic3 = Topic(unit_id=self.unit3.id, code="AAS201E-U1-T1", name="Interference")
        self.db.add_all([self.topic1, self.topic2, self.topic3])
        self.db.flush()
        self.question1 = Question(
            topic_id=self.topic1.id, exam_year=2025, exam_type="end-sem", question_no="1",
            question_text="A physics question", marks=2, category="pyq",
        )
        self.question2 = Question(
            topic_id=self.topic2.id, exam_year=2025, exam_type="end-sem", question_no="2",
            question_text="A chemistry question", marks=2, category="pyq",
        )
        self.db.add_all([self.question1, self.question2])
        self.db.flush()

        self.version = SyllabusVersion(
            code="AKTU-CSE-2026-27", title="AKTU CSE A-Series 2026-27",
            academic_year="2026-2027", status="published", is_public=False,
        )
        self.db.add(self.version)
        self.db.flush()
        self.vs1 = SyllabusVersionSubject(syllabus_version_id=self.version.id, subject_id=self.subject1.id, position=1, semester=1)
        self.vs2 = SyllabusVersionSubject(syllabus_version_id=self.version.id, subject_id=self.subject2.id, position=2, semester=1)
        self.vs3 = SyllabusVersionSubject(syllabus_version_id=self.version.id, subject_id=self.subject_sem2.id, position=3, semester=2)
        # One canonical subject can have separate course-code placements in both semesters.
        self.vs1_sem2 = SyllabusVersionSubject(
            syllabus_version_id=self.version.id, subject_id=self.subject1.id,
            position=1, semester=2, code_override="AAS201E",
        )
        self.db.add_all([self.vs1, self.vs2, self.vs3, self.vs1_sem2])
        self.db.flush()
        for version_subject, unit, topic in [
            (self.vs1, self.unit1, self.topic1),
            (self.vs2, self.unit2, self.topic2),
            (self.vs3, self.unit3, self.topic3),
            (self.vs1_sem2, self.unit1, self.topic1),
        ]:
            version_unit = SyllabusVersionUnit(version_subject_id=version_subject.id, unit_id=unit.id, position=1)
            self.db.add(version_unit)
            self.db.flush()
            self.db.add(SyllabusVersionTopic(version_unit_id=version_unit.id, topic_id=topic.id, position=1))
        self.selection = CollegeSyllabusSelection(
            cohort_id=self.cohort.id, syllabus_version_id=self.version.id, is_active=True,
        )
        self.db.add(self.selection)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_approved_member_without_onboarding_profile_can_manage_subjects(self):
        self.db.delete(self.profile)
        self.db.commit()
        options = get_my_subject_options(self.student, self.db)
        self.assertEqual(options["semester_offering_id"], self.offering.id)
        self.assertTrue(options["can_select"])
        result = update_my_subject_enrollments(StudentSubjectEnrollmentUpdate(semester_offering_id=self.offering.id, version_subject_ids=[self.vs1.id]), self.student, self.db)
        self.assertEqual(result["selected_version_subject_ids"], [self.vs1.id])
        self.assertIsNone(self.db.get(StudentStudyProfile, self.student.id))

    def test_profile_free_membership_does_not_guess_between_active_semesters(self):
        self.db.delete(self.profile)
        self.db.add(SemesterOffering(cohort_id=self.cohort.id, semester=2, academic_year="2026-2027", is_active=True))
        self.db.commit()
        with self.assertRaises(HTTPException) as caught:
            get_my_subject_options(self.student, self.db)
        self.assertEqual(caught.exception.status_code, 409)

    def test_conflicting_profile_cannot_override_an_approved_membership(self):
        other_cohort = Cohort(college_id=self.college.id, branch="ECE", admission_year=2026)
        self.db.add(other_cohort); self.db.flush()
        self.profile.cohort_id = other_cohort.id
        self.db.commit()
        with self.assertRaises(HTTPException) as caught:
            get_my_subject_options(self.student, self.db)
        self.assertEqual(caught.exception.status_code, 409)

    def test_options_list_only_current_semester_and_mark_selected_subjects(self):
        result = get_my_subject_options(self.student, self.db)
        self.assertEqual(result["semester"], 1)
        self.assertEqual(result["semester_offering_id"], self.offering.id)
        self.assertEqual([item["code"] for item in result["subjects"]], ["AAS101E", "AAS102D"])
        self.assertTrue(all(not item["selected"] for item in result["subjects"]))

    def test_student_can_select_and_deselect_subjects_without_deleting_progress_or_history(self):
        result = update_my_subject_enrollments(
            StudentSubjectEnrollmentUpdate(
                semester_offering_id=self.offering.id,
                version_subject_ids=[self.vs1.id, self.vs2.id],
            ), self.student, self.db,
        )
        self.assertEqual(result["selected_count"], 2)
        self.assertEqual(accessible_subject_ids(self.db, self.student), {self.subject1.id, self.subject2.id})
        self.assertEqual(selected_student_topic_ids(self.db, self.student), {self.topic1.id, self.topic2.id})

        progress = Progress(user_id=self.student.id, topic_id=self.topic1.id, done=True)
        self.db.add(progress)
        self.db.commit()
        enrollment = self.db.scalars(select(StudentSubjectEnrollment).where(
            StudentSubjectEnrollment.user_id == self.student.id,
            StudentSubjectEnrollment.version_subject_id == self.vs1.id,
        )).one()
        original_id = enrollment.id

        update_my_subject_enrollments(
            StudentSubjectEnrollmentUpdate(
                semester_offering_id=self.offering.id,
                version_subject_ids=[self.vs2.id],
            ), self.student, self.db,
        )
        self.db.refresh(enrollment)
        self.assertFalse(enrollment.is_active)
        self.assertIsNotNone(enrollment.deselected_at)
        self.assertEqual(enrollment.id, original_id)
        self.assertTrue(self.db.get(Progress, progress.id).done)
        self.assertEqual(selected_student_topic_ids(self.db, self.student), {self.topic2.id})
        self.assertFalse(question_is_accessible(self.question1, set(), selected_student_topic_ids(self.db, self.student)))
        self.assertTrue(question_is_accessible(self.question2, set(), selected_student_topic_ids(self.db, self.student)))

        # Re-selecting restores the same historical row rather than creating a duplicate.
        update_my_subject_enrollments(
            StudentSubjectEnrollmentUpdate(
                semester_offering_id=self.offering.id,
                version_subject_ids=[self.vs1.id, self.vs2.id],
            ), self.student, self.db,
        )
        active = self.db.scalars(select(StudentSubjectEnrollment).where(
            StudentSubjectEnrollment.user_id == self.student.id,
            StudentSubjectEnrollment.version_subject_id == self.vs1.id,
        )).one()
        self.assertEqual(active.id, original_id)
        self.assertTrue(active.is_active)
        self.assertIsNone(active.deselected_at)


    def test_same_canonical_subject_has_distinct_semester_placements_and_student_cannot_cross_semester(self):
        update_my_subject_enrollments(
            StudentSubjectEnrollmentUpdate(
                semester_offering_id=self.offering.id,
                version_subject_ids=[self.vs1.id],
            ), self.student, self.db,
        )
        current = get_authorized_subject_syllabus(
            self.db, self.subject1.id, self.student, self.cohort.id,
        )
        self.assertEqual(current["semester"], 1)
        self.assertEqual(current["code"], "AAS101E")

        other_semester = get_authorized_subject_syllabus(
            self.db, self.subject1.id, self.student, self.cohort.id, semester=2,
        )
        self.assertIsNone(other_semester)

    def test_semester_two_subject_is_rejected_for_semester_one_offering(self):
        with self.assertRaises(HTTPException) as caught:
            update_my_subject_enrollments(
                StudentSubjectEnrollmentUpdate(
                    semester_offering_id=self.offering.id,
                    version_subject_ids=[self.vs3.id],
                ), self.student, self.db,
            )
        self.assertEqual(caught.exception.status_code, 422)

    def test_either_or_choice_group_is_enforced_server_side(self):
        self.vs1.choice_group = "physics_chemistry"
        self.vs1.choice_option = "physics"
        # Reuse the other canonical subject already present as vs2 by making
        # that placement the alternate and group both choices.
        self.vs2.choice_group = "physics_chemistry"
        self.vs2.choice_option = "chemistry"
        self.db.commit()
        with self.assertRaises(HTTPException) as caught:
            update_my_subject_enrollments(
                StudentSubjectEnrollmentUpdate(
                    semester_offering_id=self.offering.id,
                    version_subject_ids=[self.vs1.id, self.vs2.id],
                ), self.student, self.db,
            )
        self.assertEqual(caught.exception.status_code, 422)
        self.assertIn("one subject", str(caught.exception.detail).lower())
        self.assertEqual(
            self.db.scalars(select(StudentSubjectEnrollment)).all(),
            [],
        )

    def test_second_semester_requires_complementary_choice_from_previous_semester(self):
        self.vs1.choice_group = "physics_chemistry"
        self.vs1.choice_option = "physics"
        self.vs2.choice_group = "physics_chemistry"
        self.vs2.choice_option = "chemistry"
        self.vs3.choice_group = "physics_chemistry"
        self.vs3.choice_option = "physics"
        chemistry_semester_two = SyllabusVersionSubject(
            syllabus_version_id=self.version.id,
            subject_id=self.subject2.id,
            position=2,
            semester=2,
            code_override="AAS202D",
            choice_group="physics_chemistry",
            choice_option="chemistry",
        )
        self.db.add(chemistry_semester_two)
        self.db.flush()
        version_unit = SyllabusVersionUnit(
            version_subject_id=chemistry_semester_two.id,
            unit_id=self.unit2.id,
            position=1,
        )
        self.db.add(version_unit)
        self.db.flush()
        self.db.add(SyllabusVersionTopic(
            version_unit_id=version_unit.id,
            topic_id=self.topic2.id,
            position=1,
        ))
        self.db.commit()

        # Semester I selection remains active in its own offering after rollover.
        update_my_subject_enrollments(
            StudentSubjectEnrollmentUpdate(
                semester_offering_id=self.offering.id,
                version_subject_ids=[self.vs1.id],
            ), self.student, self.db,
        )
        self.offering.is_active = False
        semester_two_offering = SemesterOffering(
            cohort_id=self.cohort.id, semester=2, academic_year="2026-2027", is_active=True,
        )
        self.db.add(semester_two_offering)
        self.profile.semester = 2
        self.db.commit()

        options = get_my_subject_options(self.student, self.db)
        self.assertEqual(options["semester"], 2)
        by_code = {item["code"]: item for item in options["subjects"]}
        self.assertTrue(by_code["AAS201E"]["blocked_by_previous_choice"])
        self.assertFalse(by_code["AAS202D"]["blocked_by_previous_choice"])

        with self.assertRaises(HTTPException) as caught:
            update_my_subject_enrollments(
                StudentSubjectEnrollmentUpdate(
                    semester_offering_id=semester_two_offering.id,
                    version_subject_ids=[self.vs3.id],
                ), self.student, self.db,
            )
        self.assertEqual(caught.exception.status_code, 422)
        self.assertIn("choose the other course", str(caught.exception.detail).lower())

        result = update_my_subject_enrollments(
            StudentSubjectEnrollmentUpdate(
                semester_offering_id=semester_two_offering.id,
                version_subject_ids=[chemistry_semester_two.id],
            ), self.student, self.db,
        )
        self.assertEqual(result["selected_version_subject_ids"], [chemistry_semester_two.id])
        previous_enrollment = self.db.scalars(select(StudentSubjectEnrollment).where(
            StudentSubjectEnrollment.user_id == self.student.id,
            StudentSubjectEnrollment.semester_offering_id == self.offering.id,
            StudentSubjectEnrollment.version_subject_id == self.vs1.id,
        )).one()
        self.assertTrue(previous_enrollment.is_active)

    def test_stale_semester_offering_is_rejected(self):
        with self.assertRaises(HTTPException) as caught:
            update_my_subject_enrollments(
                StudentSubjectEnrollmentUpdate(
                    semester_offering_id=self.offering.id + 100,
                    version_subject_ids=[self.vs1.id],
                ), self.student, self.db,
            )
        self.assertEqual(caught.exception.status_code, 409)


if __name__ == "__main__":
    unittest.main()
