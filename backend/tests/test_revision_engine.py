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
    ClassMembership, College, CollegeSyllabusSelection, Cohort, PracticeAttempt,
    Program, Question, RevisionSchedule, StudentStudyProfile, Subject,
    SyllabusVersion, SyllabusVersionSubject, SyllabusVersionTopic,
    SyllabusVersionUnit, Topic, Unit, User,
)
from app.routers.revision import revision_dashboard, review_due_question
from app.schemas.learning_tools import PracticeAttemptCreate
from app.schemas.revision import RevisionReview
from app.routers.learning_tools import record_practice_attempt
from app.services.revision_engine import record_outcome


class SmartRevisionTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.college = College(name="Revision College", slug="revision-college")
        self.db.add(self.college); self.db.flush()
        self.cohort = Cohort(college_id=self.college.id, branch="CSE", admission_year=2026)
        self.user = User(email="revision-student@example.test", password_hash="x", college_id=self.college.id)
        self.db.add_all([self.cohort, self.user]); self.db.flush()
        self.program = Program(college="Revision Catalog", branch="CSE", year=1, semester=1)
        self.db.add(self.program); self.db.flush()
        self.subject = Subject(program_id=self.program.id, code="REV101", name="Revision Mathematics", type="theory")
        self.db.add(self.subject); self.db.flush()
        self.unit = Unit(subject_id=self.subject.id, number=1, title="Foundations")
        self.db.add(self.unit); self.db.flush()
        self.topic = Topic(unit_id=self.unit.id, code="REV101-U1-T1", name="Functions")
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
        self.db.add(ClassMembership(user_id=self.user.id, cohort_id=self.cohort.id, role="student", is_active=True))
        version = SyllabusVersion(code="REV-TEST", title="Revision test syllabus", academic_year="2026-2027", status="published")
        self.db.add(version); self.db.flush()
        vs = SyllabusVersionSubject(syllabus_version_id=version.id, subject_id=self.subject.id, position=1)
        self.db.add(vs); self.db.flush()
        vu = SyllabusVersionUnit(version_subject_id=vs.id, unit_id=self.unit.id, position=1)
        self.db.add(vu); self.db.flush()
        self.db.add(SyllabusVersionTopic(version_unit_id=vu.id, topic_id=self.topic.id, position=1))
        self.db.add(CollegeSyllabusSelection(cohort_id=self.cohort.id, syllabus_version_id=version.id, is_active=True))
        self.db.add(StudentStudyProfile(user_id=self.user.id, college_id=self.college.id, cohort_id=self.cohort.id, setup_complete=True))
        self.db.commit()

    def tearDown(self):
        self.db.close(); self.engine.dispose()

    def test_practice_attempt_creates_spaced_schedule_without_exposing_keys(self):
        result = record_practice_attempt(
            PracticeAttemptCreate(question_id=self.question.id, selected_option_keys=["A"]),
            self.user,
            self.db,
        )
        self.assertEqual(result["outcome"], "correct")
        schedule = self.db.scalars(select(RevisionSchedule).where(RevisionSchedule.user_id == self.user.id)).one()
        self.assertEqual(schedule.interval_days, 1)
        self.assertEqual(schedule.repetitions, 1)
        self.assertEqual(schedule.last_outcome, "correct")
        self.assertEqual(self.db.scalars(select(PracticeAttempt)).all().__len__(), 1)

    def test_revision_dashboard_returns_safe_due_question_and_topic_signal(self):
        record_outcome(
            self.db, user_id=self.user.id, question_id=self.question.id,
            topic_id=self.topic.id, outcome="incorrect",
            reviewed_at=datetime.now(timezone.utc) - timedelta(days=2),
        )
        self.db.commit()
        dashboard = revision_dashboard(40, self.user, self.db)
        self.assertEqual(dashboard["summary"]["due_count"], 1)
        self.assertEqual(len(dashboard["due_items"]), 1)
        item = dashboard["due_items"][0]
        self.assertEqual(item["question_id"], self.question.id)
        self.assertNotIn("answer_text", item)
        self.assertNotIn("solution_text", item)
        self.assertTrue(all("is_correct" not in option for option in item["options"]))
        self.assertTrue(dashboard["topic_recommendations"])
        self.assertFalse(dashboard["topic_recommendations"][0]["sample_size_sufficient"])

    def test_self_rating_reschedules_question_and_is_explicitly_not_answer_verification(self):
        record_outcome(
            self.db, user_id=self.user.id, question_id=self.question.id,
            topic_id=self.topic.id, outcome="incorrect",
        )
        self.db.commit()
        result = review_due_question(self.question.id, RevisionReview(rating="good"), self.user, self.db)
        self.assertEqual(result["last_outcome"], "good")
        self.assertEqual(result["repetitions"], 1)
        self.assertIn("does not validate an answer key", result["note"])
        schedule = self.db.scalars(select(RevisionSchedule)).one()
        self.assertGreater(schedule.due_at, datetime.now(timezone.utc).replace(tzinfo=None) if schedule.due_at.tzinfo is None else datetime.now(timezone.utc))

    def test_cannot_schedule_a_question_outside_the_users_visible_scope(self):
        private_topic = Topic(unit_id=self.unit.id, code="PRIVATE-TOPIC", name="Private")
        self.db.add(private_topic); self.db.flush()
        private_question = Question(
            topic_id=private_topic.id, exam_year=2025, exam_type="practice", question_no="P1",
            question_text="Private item", marks=1, category="practice", college="Another college",
            question_type="descriptive", is_public=False,
        )
        self.db.add(private_question); self.db.commit()
        with self.assertRaises(HTTPException) as caught:
            review_due_question(private_question.id, RevisionReview(rating="again"), self.user, self.db)
        self.assertEqual(caught.exception.status_code, 404)


if __name__ == "__main__":
    unittest.main()
