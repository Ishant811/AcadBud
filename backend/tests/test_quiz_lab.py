import importlib.util
import sys
import types
import unittest
from datetime import timedelta, timezone, datetime

from fastapi import HTTPException
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

if "bcrypt" not in sys.modules and importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from app.core.database import Base
from app.models import (
    ClassMembership, College, CollegeSyllabusSelection, Cohort, PracticeAttempt,
    Program, Question, QuizAttempt, SemesterOffering, StudentStudyProfile, StudentSubjectEnrollment, Subject, SyllabusVersion,
    SyllabusVersionSubject, SyllabusVersionTopic, SyllabusVersionUnit, Topic, Unit, User,
)
from app.routers.quizzes import (
    create_quiz, get_quiz_attempt, get_quiz_results, submit_quiz,
    update_quiz_answer,
)
from app.schemas.quiz import QuizAnswerUpdate, QuizCreate


class QuizLabTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.college = College(name="Quiz College", slug="quiz-college")
        self.db.add(self.college); self.db.flush()
        self.cohort = Cohort(college_id=self.college.id, branch="CSE", admission_year=2026)
        self.user = User(email="quiz-student@example.test", password_hash="x", college_id=self.college.id)
        self.other = User(email="other-student@example.test", password_hash="x", college_id=self.college.id)
        self.db.add_all([self.cohort, self.user, self.other]); self.db.flush()
        self.program = Program(college="Quiz Catalog", branch="CSE", year=1, semester=1)
        self.db.add(self.program); self.db.flush()
        self.subject = Subject(program_id=self.program.id, code="QUIZ101", name="Quiz Mathematics", type="theory")
        self.db.add(self.subject); self.db.flush()
        self.unit = Unit(subject_id=self.subject.id, number=1, title="Fundamentals")
        self.db.add(self.unit); self.db.flush()
        self.topic = Topic(unit_id=self.unit.id, code="QUIZ101-U1-T1", name="Foundations")
        self.db.add(self.topic); self.db.flush()
        self.q1 = Question(
            topic_id=self.topic.id, exam_year=2025, exam_type="end-sem", question_no="1a",
            question_text="Choose the correct statement.", marks=2, category="pyq",
            question_type="single_choice", options=[
                {"key": "A", "text": "Correct answer", "is_correct": True},
                {"key": "B", "text": "Incorrect answer", "is_correct": False},
            ], answer_text="A", solution_text="The first statement is correct.",
            answer_verified=True, solution_verified=True,
        )
        self.q2 = Question(
            topic_id=self.topic.id, exam_year=2024, exam_type="end-sem", question_no="2a",
            question_text="Select all correct options.", marks=3, category="pyq",
            question_type="multiple_choice", options=[
                {"key": "A", "text": "First", "is_correct": True},
                {"key": "B", "text": "Second", "is_correct": True},
                {"key": "C", "text": "Third", "is_correct": False},
            ], answer_text="A and B", solution_text="Both first and second are correct.",
            answer_verified=True, solution_verified=True,
        )
        self.db.add_all([self.q1, self.q2]); self.db.flush()
        self.db.add(ClassMembership(user_id=self.user.id, cohort_id=self.cohort.id, role="student", is_active=True))
        version = SyllabusVersion(code="QUIZ-TEST", title="Quiz test syllabus", academic_year="2026-2027", status="published")
        self.db.add(version); self.db.flush()
        vs = SyllabusVersionSubject(syllabus_version_id=version.id, subject_id=self.subject.id, position=1)
        self.db.add(vs); self.db.flush()
        vu = SyllabusVersionUnit(version_subject_id=vs.id, unit_id=self.unit.id, position=1)
        self.db.add(vu); self.db.flush()
        self.db.add(SyllabusVersionTopic(version_unit_id=vu.id, topic_id=self.topic.id, position=1))
        self.db.add(CollegeSyllabusSelection(cohort_id=self.cohort.id, syllabus_version_id=version.id, is_active=True))
        offering = SemesterOffering(cohort_id=self.cohort.id, semester=1, academic_year="2026-2027", is_active=True)
        self.db.add(offering)
        self.db.add(StudentStudyProfile(user_id=self.user.id, college_id=self.college.id, cohort_id=self.cohort.id, semester=1, setup_complete=True))
        self.db.flush()
        self.db.add(StudentSubjectEnrollment(user_id=self.user.id, semester_offering_id=offering.id, version_subject_id=vs.id, is_active=True))
        self.db.commit()

    def tearDown(self):
        self.db.close(); self.engine.dispose()

    def make_quiz(self, **kwargs):
        values = {"topic_id": self.topic.id, "subject_id": self.subject.id, "question_count": 2, "duration_minutes": 5, "mode": "topic"}
        values.update(kwargs)
        return create_quiz(QuizCreate(**values), self.user, self.db)

    def test_question_keys_and_solutions_are_hidden_until_submission(self):
        attempt = self.make_quiz()
        self.assertEqual(attempt["status"], "in_progress")
        self.assertEqual(len(attempt["questions"]), 2)
        for question in attempt["questions"]:
            self.assertNotIn("answer_text", question)
            self.assertNotIn("solution_text", question)
            self.assertNotIn("correct_option_keys", question)
            self.assertNotIn("answer_verified", question)
            self.assertTrue(all("is_correct" not in option for option in question["options"]))
        with self.assertRaises(HTTPException) as result_error:
            get_quiz_results(attempt["id"], self.user, self.db)
        self.assertEqual(result_error.exception.status_code, 409)

    def test_server_grades_only_verified_choice_questions_and_submission_is_idempotent(self):
        attempt = self.make_quiz()
        rows = attempt["questions"]
        by_question = {row["question_id"]: row for row in rows}
        update_quiz_answer(attempt["id"], by_question[self.q1.id]["id"], QuizAnswerUpdate(selected_option_keys=["A"]), self.user, self.db)
        update_quiz_answer(attempt["id"], by_question[self.q2.id]["id"], QuizAnswerUpdate(selected_option_keys=["A"]), self.user, self.db)
        result = submit_quiz(attempt["id"], self.user, self.db)
        self.assertEqual(result["status"], "submitted")
        self.assertEqual(result["correct_count"], 1)
        self.assertEqual(result["incorrect_count"], 1)
        self.assertEqual(result["gradable_count"], 2)
        self.assertEqual(result["score_percent"], 50.0)
        self.assertEqual({q["outcome"] for q in result["questions"]}, {"correct", "incorrect"})
        self.assertIn("solution_text", result["questions"][0])
        submitted_at = result["submitted_at"]
        again = submit_quiz(attempt["id"], self.user, self.db)
        self.assertEqual(again["submitted_at"], submitted_at)
        self.assertEqual(again["correct_count"], 1)
        # Quiz outcomes are deliberately separate from ordinary Question Lab practice attempts.
        self.assertEqual(self.db.scalars(select(PracticeAttempt)).all(), [])

    def test_question_lab_search_and_exam_year_filters_are_applied_on_the_server(self):
        attempt = self.make_quiz(question_count=1, search="select all correct", exam_year=2024)
        self.assertEqual(len(attempt["questions"]), 1)
        self.assertEqual(attempt["questions"][0]["question_id"], self.q2.id)

    def test_question_collection_filter_is_applied_on_the_server(self):
        self.q2.category = "practice"
        self.q2.college = self.college.name
        self.db.commit()
        attempt = self.make_quiz(question_count=1, category="practice")
        self.assertEqual(len(attempt["questions"]), 1)
        self.assertEqual(attempt["questions"][0]["question_id"], self.q2.id)

    def test_only_one_active_quiz_per_student(self):
        first = self.make_quiz()
        with self.assertRaises(HTTPException) as conflict:
            self.make_quiz()
        self.assertEqual(conflict.exception.status_code, 409)
        update_quiz_answer(first["id"], first["questions"][0]["id"], QuizAnswerUpdate(selected_option_keys=["A"]), self.user, self.db)
        submit_quiz(first["id"], self.user, self.db)
        second = self.make_quiz()
        self.assertNotEqual(first["id"], second["id"])

    def test_written_answers_are_never_auto_graded(self):
        self.q1.question_type = "descriptive"
        self.q1.answer_verified = True
        self.q1.options = None
        self.db.commit()
        attempt = self.make_quiz(question_count=1, duration_minutes=None, question_ids=[self.q1.id], mode="saved")
        row = attempt["questions"][0]
        update_quiz_answer(attempt["id"], row["id"], QuizAnswerUpdate(submitted_answer="My working"), self.user, self.db)
        result = submit_quiz(attempt["id"], self.user, self.db)
        question = result["questions"][0]
        self.assertEqual(question["outcome"], "needs_review")
        self.assertIsNone(result["score_percent"])
        self.assertEqual(result["needs_review_count"], 1)

    def test_attempts_are_user_scoped_and_unknown_options_rejected(self):
        attempt = self.make_quiz()
        with self.assertRaises(HTTPException) as hidden:
            get_quiz_attempt(attempt["id"], self.other, self.db)
        self.assertEqual(hidden.exception.status_code, 404)
        row = attempt["questions"][0]
        with self.assertRaises(HTTPException) as invalid:
            update_quiz_answer(attempt["id"], row["id"], QuizAnswerUpdate(selected_option_keys=["SECRET"]), self.user, self.db)
        self.assertEqual(invalid.exception.status_code, 422)

    def test_expired_server_deadline_ends_attempt_even_after_refresh(self):
        attempt = self.make_quiz()
        stored = self.db.get(QuizAttempt, attempt["id"])
        stored.deadline_at = datetime.now(timezone.utc) - timedelta(seconds=10)
        self.db.commit()
        ended = get_quiz_attempt(attempt["id"], self.user, self.db)
        self.assertEqual(ended["status"], "timed_out")
        self.assertNotIn("questions", ended)
        results = get_quiz_results(attempt["id"], self.user, self.db)
        self.assertEqual(results["status"], "timed_out")
        self.assertEqual(results["unanswered_count"], 2)

    def test_unavailable_source_question_ids_are_rejected(self):
        with self.assertRaises(HTTPException) as error:
            self.make_quiz(question_ids=[self.q1.id, 999999], mode="saved")
        self.assertEqual(error.exception.status_code, 404)


if __name__ == "__main__":
    unittest.main()
