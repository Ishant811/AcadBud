import importlib.util
import sys
import types
import unittest
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

if "bcrypt" not in sys.modules and importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from app.core.database import Base
from app.models import (
    AuditEvent, ClassMembership, ClassroomAssessment, College,
    CollegeSyllabusSelection, Cohort, FacultyAssignment, PracticeAttempt,
    Program, Question, QuizAttempt, RevisionSchedule, SemesterOffering, StudentStudyProfile, StudentSubjectEnrollment, Subject,
    SyllabusVersion, SyllabusVersionSubject, SyllabusVersionTopic,
    SyllabusVersionUnit, Topic, Unit, User,
)
from app.routers.classroom import (
    assessment_results, close_assessment, create_assessment,
    list_faculty_assessments, list_student_assessments, publish_assessment,
    start_assessment,
)
from app.routers.quizzes import submit_quiz, update_quiz_answer
from app.schemas.classroom import ClassroomAssessmentCreate
from app.schemas.quiz import QuizAnswerUpdate


class ClassroomAssessmentTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.college = College(name="Classroom College", slug="classroom-college")
        self.db.add(self.college); self.db.flush()
        self.cohort = Cohort(college_id=self.college.id, branch="CSE", admission_year=2026)
        self.other_cohort = Cohort(college_id=self.college.id, branch="ECE", admission_year=2026)
        self.student = User(email="classroom-student@example.test", password_hash="x", college_id=self.college.id)
        self.other_student = User(email="outside-student@example.test", password_hash="x", college_id=self.college.id)
        self.faculty = User(email="classroom-faculty@example.test", password_hash="x", college_id=self.college.id)
        self.other_faculty = User(email="other-faculty@example.test", password_hash="x", college_id=self.college.id)
        self.db.add_all([self.cohort, self.other_cohort, self.student, self.other_student, self.faculty, self.other_faculty]); self.db.flush()
        self.program = Program(college="Classroom Catalog", branch="CSE", year=1, semester=1)
        self.db.add(self.program); self.db.flush()
        self.subject = Subject(program_id=self.program.id, code="CLS101", name="Classroom Mathematics", type="theory")
        self.db.add(self.subject); self.db.flush()
        self.unit = Unit(subject_id=self.subject.id, number=1, title="Fundamentals")
        self.db.add(self.unit); self.db.flush()
        self.topic = Topic(unit_id=self.unit.id, code="CLS101-U1-T1", name="Foundations")
        self.db.add(self.topic); self.db.flush()
        self.question = Question(
            topic_id=self.topic.id, exam_year=2025, exam_type="end-sem", question_no="1a",
            question_text="Choose the correct statement.", marks=2, category="pyq",
            question_type="single_choice", options=[
                {"key": "A", "text": "Correct answer", "is_correct": True},
                {"key": "B", "text": "Incorrect answer", "is_correct": False},
            ], answer_text="A", solution_text="The first statement is correct.",
            answer_verified=True, solution_verified=True,
        )
        self.db.add(self.question); self.db.flush()
        self.db.add_all([
            ClassMembership(user_id=self.student.id, cohort_id=self.cohort.id, role="student", is_active=True),
            ClassMembership(user_id=self.other_student.id, cohort_id=self.other_cohort.id, role="student", is_active=True),
            FacultyAssignment(user_id=self.faculty.id, cohort_id=self.cohort.id, subject_id=self.subject.id, is_active=True),
        ])
        version = SyllabusVersion(code="CLS-TEST", title="Classroom test syllabus", academic_year="2026-2027", status="published")
        self.db.add(version); self.db.flush()
        vs = SyllabusVersionSubject(syllabus_version_id=version.id, subject_id=self.subject.id, position=1)
        self.db.add(vs); self.db.flush()
        vu = SyllabusVersionUnit(version_subject_id=vs.id, unit_id=self.unit.id, position=1)
        self.db.add(vu); self.db.flush()
        self.db.add(SyllabusVersionTopic(version_unit_id=vu.id, topic_id=self.topic.id, position=1))
        self.db.add(CollegeSyllabusSelection(cohort_id=self.cohort.id, syllabus_version_id=version.id, is_active=True))
        offering = SemesterOffering(cohort_id=self.cohort.id, semester=1, academic_year="2026-2027", is_active=True)
        self.db.add(offering)
        self.db.add(StudentStudyProfile(user_id=self.student.id, college_id=self.college.id, cohort_id=self.cohort.id, semester=1, setup_complete=True))
        self.db.add(StudentStudyProfile(user_id=self.other_student.id, college_id=self.college.id, cohort_id=self.other_cohort.id, semester=1, setup_complete=True))
        self.db.flush()
        self.db.add(StudentSubjectEnrollment(user_id=self.student.id, semester_offering_id=offering.id, version_subject_id=vs.id, is_active=True))
        self.db.commit()

    def tearDown(self):
        self.db.close(); self.engine.dispose()

    def create_draft(self, **overrides):
        values = {
            "cohort_id": self.cohort.id,
            "subject_id": self.subject.id,
            "title": "Unit 1 knowledge check",
            "instructions": "Read each question carefully.",
            "question_ids": [self.question.id],
            "duration_minutes": 15,
            "attempt_limit": 1,
            "publish_immediately": False,
        }
        values.update(overrides)
        return create_assessment(ClassroomAssessmentCreate(**values), self.faculty, self.db)

    def test_faculty_can_publish_and_students_can_complete_assessment_through_quiz_engine(self):
        draft = self.create_draft()
        self.assertEqual(draft["status"], "draft")
        self.assertEqual(list_student_assessments(self.student, self.db)["items"], [])
        published = publish_assessment(draft["id"], self.faculty, self.db)
        self.assertEqual(published["status"], "published")
        student_list = list_student_assessments(self.student, self.db)
        self.assertEqual(len(student_list["items"]), 1)
        self.assertTrue(student_list["items"][0]["can_start"])

        attempt = start_assessment(draft["id"], self.student, self.db)
        self.assertEqual(attempt["assessment_id"], draft["id"])
        row = attempt["questions"][0]
        self.assertNotIn("answer_text", row)
        self.assertNotIn("correct_option_keys", row)
        update_quiz_answer(attempt["id"], row["id"], QuizAnswerUpdate(selected_option_keys=["A"]), self.student, self.db)
        result = submit_quiz(attempt["id"], self.student, self.db)
        self.assertEqual(result["status"], "submitted")
        self.assertEqual(result["score_percent"], 100.0)
        self.assertEqual(self.db.get(QuizAttempt, attempt["id"]).assessment_id, draft["id"])
        schedule = self.db.scalars(select(RevisionSchedule).where(
            RevisionSchedule.user_id == self.student.id,
            RevisionSchedule.question_id == self.question.id,
        )).one()
        self.assertEqual(schedule.last_outcome, "correct")
        # Assessment answers feed the revision engine without becoming ordinary
        # Question Lab practice attempts.
        self.assertEqual(self.db.scalars(select(PracticeAttempt).where(PracticeAttempt.user_id == self.student.id)).all(), [])

        report = assessment_results(draft["id"], self.faculty, self.db)
        self.assertEqual(len(report["student_results"]), 1)
        self.assertEqual(report["student_results"][0]["email"], self.student.email)
        self.assertEqual(report["student_results"][0]["best_score_percent"], 100.0)
        self.assertEqual(report["topic_results"][0]["accuracy_percent"], 100.0)
        self.assertTrue(self.db.scalars(select(AuditEvent).where(AuditEvent.resource_type == "classroom_assessment")).all())

    def test_attempt_limit_and_closed_assessment_are_enforced_server_side(self):
        draft = self.create_draft()
        publish_assessment(draft["id"], self.faculty, self.db)
        attempt = start_assessment(draft["id"], self.student, self.db)
        submit_quiz(attempt["id"], self.student, self.db)
        with self.assertRaises(HTTPException) as exhausted:
            start_assessment(draft["id"], self.student, self.db)
        self.assertEqual(exhausted.exception.status_code, 409)
        close_assessment(draft["id"], self.faculty, self.db)
        with self.assertRaises(HTTPException) as closed:
            start_assessment(draft["id"], self.student, self.db)
        self.assertEqual(closed.exception.status_code, 404)

    def test_student_and_unassigned_faculty_cannot_cross_scope_boundaries(self):
        draft = self.create_draft()
        with self.assertRaises(HTTPException) as outside:
            start_assessment(draft["id"], self.other_student, self.db)
        self.assertEqual(outside.exception.status_code, 404)
        with self.assertRaises(HTTPException) as unauthorized:
            publish_assessment(draft["id"], self.other_faculty, self.db)
        self.assertEqual(unauthorized.exception.status_code, 404)
        with self.assertRaises(HTTPException) as cannot_create:
            create_assessment(ClassroomAssessmentCreate(
                cohort_id=self.cohort.id, subject_id=self.subject.id, title="Unauthorized quiz",
                question_ids=[self.question.id],
            ), self.other_faculty, self.db)
        self.assertEqual(cannot_create.exception.status_code, 404)

    def test_student_cannot_start_assessment_after_selecting_a_different_cohort(self):
        draft = self.create_draft()
        publish_assessment(draft["id"], self.faculty, self.db)
        # The account still has its active membership in the original cohort,
        # but the current selected study profile has changed. Listing and direct
        # start must enforce the same selected-cohort boundary.
        profile = self.db.get(StudentStudyProfile, self.student.id)
        profile.cohort_id = self.other_cohort.id
        self.db.commit()

        visible = list_student_assessments(self.student, self.db)
        self.assertFalse(visible["scope_available"])
        self.assertEqual(visible["items"], [])
        with self.assertRaises(HTTPException) as caught:
            start_assessment(draft["id"], self.student, self.db)
        self.assertEqual(caught.exception.status_code, 404)

    def test_faculty_list_is_scoped_to_active_assignment(self):
        draft = self.create_draft()
        listed = list_faculty_assessments(self.faculty, self.db)
        self.assertEqual([item["id"] for item in listed["items"]], [draft["id"]])
        with self.assertRaises(HTTPException) as unauthorized:
            list_faculty_assessments(self.other_faculty, self.db)
        self.assertEqual(unauthorized.exception.status_code, 403)

    def test_faculty_cannot_select_question_outside_cohort_published_syllabus(self):
        # This topic is in the same catalog subject, but intentionally absent from
        # the cohort's published syllabus version. Authoring must fail closed.
        outside_topic = Topic(unit_id=self.unit.id, code="CLS101-U1-T2", name="Not assigned in syllabus")
        self.db.add(outside_topic); self.db.flush()
        outside_question = Question(
            topic_id=outside_topic.id, exam_year=2025, exam_type="end-sem", question_no="2a",
            question_text="Question from an excluded topic.", marks=2, category="pyq",
            question_type="single_choice", options=[
                {"key": "A", "text": "Option A", "is_correct": True},
                {"key": "B", "text": "Option B", "is_correct": False},
            ], answer_text="A", answer_verified=True,
        )
        self.db.add(outside_question); self.db.commit()

        with self.assertRaises(HTTPException) as caught:
            self.create_draft(question_ids=[outside_question.id])
        self.assertEqual(caught.exception.status_code, 404)

    def test_past_due_date_cannot_be_published(self):
        draft = self.create_draft(due_at=datetime.now(timezone.utc) - timedelta(days=1))
        with self.assertRaises(HTTPException) as caught:
            publish_assessment(draft["id"], self.faculty, self.db)
        self.assertEqual(caught.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()
