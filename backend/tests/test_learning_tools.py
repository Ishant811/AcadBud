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
from app.models import College, Cohort, Program, Subject, Unit, Topic, User, Question, Bookmark, Progress, StudyPlanItem
from app.routers.learning_tools import (
    add_bookmark, create_study_plan_item, generate_study_plan,
    list_bookmarks, remove_bookmark, update_study_plan_item,
)
from app.schemas.learning_tools import BookmarkCreate, StudyPlanCreate, StudyPlanGenerate, StudyPlanUpdate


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
