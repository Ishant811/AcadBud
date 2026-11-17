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
from app.models import (College, Cohort, Program, Subject, Unit, Topic, User, Question, Bookmark, Progress, StudyPlanItem, ClassMembership, StudentStudyProfile, CollegeSyllabusSelection, SemesterOffering, StudentSubjectEnrollment, SyllabusVersion, SyllabusVersionSubject, SyllabusVersionUnit, SyllabusVersionTopic)
from app.routers.learning_tools import (
    add_bookmark, create_study_plan_item, generate_study_plan,
    list_bookmarks, remove_bookmark, update_study_plan_item,
    record_practice_attempt, list_practice_attempts, summarize_practice_attempts,
)
from app.schemas.learning_tools import (
    BookmarkCreate, BookmarkOut, StudyPlanCreate, StudyPlanGenerate, StudyPlanUpdate,
    PracticeAttemptCreate,
)


class LearningToolsTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.college = College(name="College", slug="college")
        self.db.add(self.college)
        self.db.flush()
        self.cohort = Cohort(college_id=self.college.id, branch="CSE", admission_year=2026)
        self.db.add(self.cohort)
        self.user = User(email="learner@example.test", password_hash="x", college_id=self.college.id)
        self.other = User(email="other@example.test", password_hash="x", college_id=self.college.id)
        self.db.add_all([self.cohort, self.user, self.other])
        self.db.flush()
        self.program = Program(college="Shared Catalog", branch="CSE", year=1, semester=1)
        self.db.add(self.program)
        self.db.flush()
        self.subject = Subject(program_id=self.program.id, code="MAT101", name="Mathematics", type="theory")
        self.db.add(self.subject)
        self.db.flush()
        self.unit = Unit(subject_id=self.subject.id, number=1, title="Matrices")
        self.db.add(self.unit)
        self.db.flush()
        self.topic1 = Topic(unit_id=self.unit.id, code="MAT101-U1-T1", name="Rank")
        self.topic2 = Topic(unit_id=self.unit.id, code="MAT101-U1-T2", name="Eigenvalues")
        self.db.add_all([self.topic1, self.topic2])
        self.db.flush()
        self.question = Question(topic_id=self.topic1.id, exam_year=2025, exam_type="end-sem", question_no="1a", question_text="Find the rank", marks=5, category="pyq")
        self.db.add(self.question)
        self.db.flush()
        self.db.add(ClassMembership(user_id=self.user.id, cohort_id=self.cohort.id, role="student", is_active=True))
        version = SyllabusVersion(code="STUDENT-TEST", title="Student test syllabus", academic_year="2026-2027", status="published")
        self.db.add(version); self.db.flush()
        version_subject = SyllabusVersionSubject(syllabus_version_id=version.id, subject_id=self.subject.id, position=1)
        self.db.add(version_subject); self.db.flush()
        version_unit = SyllabusVersionUnit(version_subject_id=version_subject.id, unit_id=self.unit.id, position=1)
        self.db.add(version_unit); self.db.flush()
        self.db.add_all([
            SyllabusVersionTopic(version_unit_id=version_unit.id, topic_id=self.topic1.id, position=1),
            SyllabusVersionTopic(version_unit_id=version_unit.id, topic_id=self.topic2.id, position=2),
        ])
        selection = CollegeSyllabusSelection(cohort_id=self.cohort.id, syllabus_version_id=version.id, is_active=True)
        self.db.add(selection)
        offering = SemesterOffering(cohort_id=self.cohort.id, semester=1, academic_year="2026-2027", is_active=True)
        self.db.add(offering)
        self.db.add(StudentStudyProfile(user_id=self.user.id, college_id=self.college.id, cohort_id=self.cohort.id, semester=1, setup_complete=True))
        self.db.flush()
        self.db.add(StudentSubjectEnrollment(user_id=self.user.id, semester_offering_id=offering.id, version_subject_id=version_subject.id, is_active=True))
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_bookmarks_are_owned_and_duplicate_is_rejected(self):
        bookmark = add_bookmark(BookmarkCreate(question_id=self.question.id), self.user, self.db)
        self.assertEqual(bookmark["question_id"], self.question.id)
        self.assertEqual(len(list_bookmarks(self.user, self.db)), 1)
        with self.assertRaises(HTTPException) as error:
            add_bookmark(BookmarkCreate(question_id=self.question.id), self.user, self.db)
        self.assertEqual(error.exception.status_code, 409)
        with self.assertRaises(HTTPException) as hidden:
            remove_bookmark(bookmark["id"], self.other, self.db)
        self.assertEqual(hidden.exception.status_code, 404)
        remove_bookmark(bookmark["id"], self.user, self.db)
        self.assertEqual(list_bookmarks(self.user, self.db), [])

    def test_bookmark_read_contract_supports_reopening_and_safe_rich_preview(self):
        self.question.question_no = "2b"
        self.question.paper_code = "MATH-2025-A"
        self.question.question_type = "single_choice"
        self.question.options = [
            {"key": "A", "text": "\\(x^2\\)", "is_correct": True},
            {"key": "B", "text": "\\(x^3\\)", "is_correct": False},
        ]
        self.question.matrix_data = [["\\(a_{11}\\)", "\\(a_{12}\\)"]]
        self.question.answer_text = "PRIVATE ANSWER"
        self.question.solution_text = "PRIVATE SOLUTION"
        self.question.image = "matrix-diagram.png"
        self.db.commit()

        bookmark = add_bookmark(BookmarkCreate(question_id=self.question.id), self.user, self.db)
        payload = BookmarkOut.model_validate(bookmark).model_dump()

        self.assertEqual(payload["topic_id"], self.topic1.id)
        self.assertEqual(payload["subject_id"], self.subject.id)
        self.assertEqual(payload["question_no"], "2b")
        self.assertEqual(payload["paper_code"], "MATH-2025-A")
        self.assertEqual(payload["options"][0]["text"], "\\(x^2\\)")
        self.assertNotIn("is_correct", payload["options"][0])
        self.assertEqual(payload["matrix_data"], [["\\(a_{11}\\)", "\\(a_{12}\\)"]])
        self.assertTrue(payload["image_url"].endswith("matrix-diagram.png"))
        self.assertNotIn("answer_text", payload)
        self.assertNotIn("solution_text", payload)

    def test_practice_attempts_are_server_graded_only_with_verified_choice_keys(self):
        self.question.question_type = "single_choice"
        self.question.options = [
            {"key": "A", "text": "Correct", "is_correct": True},
            {"key": "B", "text": "Wrong", "is_correct": False},
        ]
        self.question.answer_verified = True
        self.question.answer_text = "PRIVATE ANSWER"
        self.question.solution_text = "PRIVATE SOLUTION"
        self.question.solution_verified = True
        self.db.commit()

        correct = record_practice_attempt(PracticeAttemptCreate(question_id=self.question.id, selected_option_keys=["A"]), self.user, self.db)
        incorrect = record_practice_attempt(PracticeAttemptCreate(question_id=self.question.id, selected_option_keys=["B"]), self.user, self.db)
        self.assertEqual(correct["outcome"], "correct")
        self.assertEqual(incorrect["outcome"], "incorrect")
        self.assertTrue(correct["answer_was_verified"])
        self.assertNotIn("answer_text", correct)
        self.assertNotIn("solution_text", correct)
        self.assertNotIn("correct_option_keys", correct)
        history = list_practice_attempts(limit=50, offset=0, subject_id=None, topic_id=None, category=None, outcome=None, user=self.user, db=self.db)
        self.assertEqual(history["total"], 2)
        self.assertEqual(history["items"][0]["attempt_count"], 2)
        summary = summarize_practice_attempts(14, self.user, self.db)
        self.assertEqual(summary["total_attempts"], 2)
        self.assertEqual(summary["correct"], 1)
        self.assertEqual(summary["incorrect"], 1)

    def test_written_practice_attempt_is_never_auto_graded(self):
        self.question.question_type = "descriptive"
        self.question.answer_verified = True
        self.question.answer_text = "REFERENCE ANSWER"
        self.db.commit()
        result = record_practice_attempt(PracticeAttemptCreate(question_id=self.question.id, submitted_answer="My working"), self.user, self.db)
        self.assertEqual(result["outcome"], "needs_review")
        self.assertFalse(result["answer_was_verified"])
        self.assertEqual(result["submitted_answer"], "My working")
        self.assertNotIn("answer_text", result)

    def test_practice_attempt_history_is_user_scoped_and_honours_filters(self):
        self.question.question_type = "single_choice"
        self.question.options = [{"key": "A", "text": "A", "is_correct": True}, {"key": "B", "text": "B", "is_correct": False}]
        self.question.answer_verified = True
        self.db.commit()
        record_practice_attempt(PracticeAttemptCreate(question_id=self.question.id, selected_option_keys=["A"]), self.user, self.db)
        scoped = list_practice_attempts(limit=1, offset=0, subject_id=None, topic_id=self.topic1.id, category=None, outcome="correct", user=self.user, db=self.db)
        self.assertEqual(scoped["total"], 1)
        self.assertEqual(len(scoped["items"]), 1)
        outsider = list_practice_attempts(limit=50, offset=0, subject_id=None, topic_id=None, category=None, outcome=None, user=self.other, db=self.db)
        self.assertEqual(outsider["total"], 0)
        with self.assertRaises(HTTPException) as hidden:
            record_practice_attempt(PracticeAttemptCreate(question_id=self.question.id, selected_option_keys=["A"]), self.other, self.db)
        self.assertEqual(hidden.exception.status_code, 404)

    def test_revision_queue_includes_last_attempt_status_without_answer_data(self):
        self.question.question_type = "single_choice"
        self.question.options = [{"key": "A", "text": "A", "is_correct": True}, {"key": "B", "text": "B", "is_correct": False}]
        self.question.answer_verified = True
        self.question.answer_text = "PRIVATE"
        self.db.commit()
        add_bookmark(BookmarkCreate(question_id=self.question.id), self.user, self.db)
        record_practice_attempt(PracticeAttemptCreate(question_id=self.question.id, selected_option_keys=["B"]), self.user, self.db)
        bookmark = list_bookmarks(self.user, self.db)[0]
        self.assertEqual(bookmark["last_attempt_outcome"], "incorrect")
        self.assertEqual(bookmark["attempt_count"], 1)
        self.assertIsNotNone(bookmark["last_attempted_at"])
        self.assertNotIn("answer_text", bookmark)

    def test_bookmarks_reject_other_college_practice_questions(self):
        other_college_question = Question(
            topic_id=self.topic1.id, exam_year=2025, exam_type="quiz", question_no="P1",
            question_text="Other college practice", marks=2, category="practice", college="Other College",
        )
        self.db.add(other_college_question); self.db.commit()
        with self.assertRaises(HTTPException) as error:
            add_bookmark(BookmarkCreate(question_id=other_college_question.id), self.user, self.db)
        self.assertEqual(error.exception.status_code, 404)

    def test_topic_write_requires_active_selected_published_syllabus(self):
        outsider = User(email="outsider@example.test", password_hash="x", college_id=self.college.id)
        self.db.add(outsider); self.db.commit()
        with self.assertRaises(HTTPException) as error:
            create_study_plan_item(StudyPlanCreate(title="Out of scope", scheduled_for=date(2026, 10, 12), topic_id=self.topic1.id), outsider, self.db)
        self.assertEqual(error.exception.status_code, 404)
        self.assertEqual(self.db.query(StudyPlanItem).filter_by(user_id=outsider.id).count(), 0)

    def test_study_plan_items_are_private_and_completion_is_timestamped(self):
        item = create_study_plan_item(StudyPlanCreate(title="Revise rank", scheduled_for=date(2026, 10, 12), topic_id=self.topic1.id), self.user, self.db)
        with self.assertRaises(HTTPException) as hidden:
            update_study_plan_item(item.id, StudyPlanUpdate(status="completed"), self.other, self.db)
        self.assertEqual(hidden.exception.status_code, 404)
        updated = update_study_plan_item(item.id, StudyPlanUpdate(status="completed"), self.user, self.db)
        self.assertEqual(updated.status, "completed")
        self.assertIsNotNone(updated.completed_at)

    def test_generated_plan_prioritizes_pyq_topics_and_does_not_duplicate(self):
        result = generate_study_plan(StudyPlanGenerate(start_date=date(2026, 10, 12), end_date=date(2026, 10, 13), items_per_day=1), self.user, self.db)
        self.assertEqual(result["created_count"], 2)
        self.assertEqual(result["items"][0].topic_id, self.topic1.id)
        again = generate_study_plan(StudyPlanGenerate(start_date=date(2026, 10, 12), end_date=date(2026, 10, 13), items_per_day=1), self.user, self.db)
        self.assertEqual(again["created_count"], 0)

    def test_generated_plan_counts_official_paper_sets_separately_and_ignores_practice(self):
        # Two official sets in the same year/type count as two distinct papers.
        self.db.add_all([
            Question(topic_id=self.topic1.id, exam_year=2025, exam_type="end-sem", question_no="2a",
                     question_text="Set B question", marks=5, category="pyq", paper_code="Set B"),
            Question(topic_id=self.topic1.id, exam_year=2025, exam_type="end-sem", question_no="3a",
                     question_text="Practice question", marks=5, category="practice", paper_code="College Set"),
        ])
        self.db.commit()
        result = generate_study_plan(
            StudyPlanGenerate(start_date=date(2026, 10, 12), end_date=date(2026, 10, 13), items_per_day=1),
            self.user, self.db,
        )
        topic1_item = next(item for item in result["items"] if item.topic_id == self.topic1.id)
        self.assertIn("2 distinct official PYQ paper(s)", topic1_item.notes)

    def test_done_topics_are_not_added_to_generated_plan(self):
        self.db.add(Progress(user_id=self.user.id, topic_id=self.topic1.id, done=True))
        self.db.commit()
        result = generate_study_plan(StudyPlanGenerate(start_date=date(2026, 10, 12), end_date=date(2026, 10, 12), items_per_day=2), self.user, self.db)
        self.assertEqual(result["created_count"], 1)
        self.assertEqual(result["items"][0].topic_id, self.topic2.id)


if __name__ == "__main__":
    unittest.main()
