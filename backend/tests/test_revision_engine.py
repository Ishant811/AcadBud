import importlib.util
import sys
import types
import unittest
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import select

if "bcrypt" not in sys.modules and importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from fixtures.revision import RevisionFixture
from app.models import PracticeAttempt, Question, RevisionSchedule, Topic
from app.routers.revision import revision_dashboard, review_due_question
from app.schemas.learning_tools import PracticeAttemptCreate
from app.schemas.revision import RevisionReview
from app.routers.learning_tools import record_practice_attempt
from app.services.revision_engine import record_outcome


class SmartRevisionTests(RevisionFixture, unittest.TestCase):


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
