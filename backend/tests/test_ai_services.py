import importlib.util
import sys
import types
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from fastapi import HTTPException
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

if "bcrypt" not in sys.modules and importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from app.core.database import Base
from app.models import AIUsageRecord, College, User
from app.services.ai import run_ai_task

class AIServicesTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        college = College(name="AI College", slug="ai-college")
        self.db.add(college)
        self.db.flush()
        self.user = User(email="ai@example.test", password_hash="x", college_id=college.id)
        self.db.add(self.user)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    @patch("app.services.ai.generate_text", return_value="A matrix is a rectangular array of numbers.")
    def test_explanation_is_cached_and_usage_is_recorded(self, generate):
        first = run_ai_task(self.db, self.user, "explain", "Define a matrix")
        second = run_ai_task(self.db, self.user, "explain", "Define a matrix")
        self.assertFalse(first["cached"])
        self.assertTrue(second["cached"])
        self.assertEqual(generate.call_count, 1)
        usage = self.db.scalars(select(AIUsageRecord).where(AIUsageRecord.user_id == self.user.id)).all()
        self.assertEqual(len(usage), 1)
        self.assertEqual(usage[0].status, "success")

    def test_rejects_empty_or_unsupported_tasks(self):
        for task, content in (("translate", "hello"), ("explain", "  ")):
            with self.assertRaises(HTTPException):
                run_ai_task(self.db, self.user, task, content)

    def test_enforces_daily_limit_before_provider_call(self):
        import app.services.ai as service
        old_limit = service.AI_DAILY_REQUEST_LIMIT
        service.AI_DAILY_REQUEST_LIMIT = 1
        try:
            self.db.add(AIUsageRecord(user_id=self.user.id, provider="gemini", model="test", status="success"))
            self.db.commit()
            with patch("app.services.ai.generate_text") as generate:
                with self.assertRaises(HTTPException) as error:
                    run_ai_task(self.db, self.user, "explain", "Define a matrix")
                self.assertEqual(error.exception.status_code, 429)
                generate.assert_not_called()
        finally:
            service.AI_DAILY_REQUEST_LIMIT = old_limit

    @patch("app.services.ai.generate_text", return_value='{"questions":["What is a matrix?"],"answer_key":["A rectangular array."]}')
    def test_quiz_output_is_parsed_as_json(self, generate):
        result = run_ai_task(self.db, self.user, "make_quiz", "Matrices and their properties")
        self.assertIsInstance(result["result"], dict)
        self.assertEqual(result["result"]["questions"], ["What is a matrix?"])
        generate.assert_called_once()

if __name__ == "__main__":
    unittest.main()
