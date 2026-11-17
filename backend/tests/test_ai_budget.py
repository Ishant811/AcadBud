from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from threading import Barrier, Event, Lock
import tempfile
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models import AICacheEntry, AIUsageRecord, PDFImportJob, User
from app.services import ai
from app.services.ai_budget import AIBudgetExceeded, complete_ai_request, reserve_ai_request
from app.services.gemini import AIProviderError
from scripts import process_pdf_imports as worker


class AIBudgetTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.engine = create_engine(f"sqlite:///{Path(self.temp.name) / 'isolated.db'}", connect_args={"timeout": 15, "check_same_thread": False})
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            users = [User(email=f"budget-{n}@example.test", password_hash="unused") for n in range(2)]
            db.add_all(users)
            db.flush()
            self.user_id, self.other_id = (user.id for user in users)
            jobs = [PDFImportJob(user_id=self.user_id, original_filename="fixture.pdf", storage_path="fixture.pdf", status="queued") for _ in range(4)]
            db.add_all(jobs)
            db.flush()
            self.job_ids = [job.id for job in jobs]
            db.commit()

    def tearDown(self):
        self.engine.dispose()
        self.temp.cleanup()

    def test_mixed_concurrent_api_and_worker_calls_share_one_allowance(self):
        barrier = Barrier(8)
        calls = []
        lock = Lock()
        def provider(*args, **kwargs):
            with lock:
                calls.append(1)
            return '{"questions":[{"question_text":"Draft"}]}'
        def attempt(index):
            with Session(self.engine) as db:
                user = db.get(User, self.user_id)
                barrier.wait(timeout=10)
                if index % 2:
                    job = db.get(PDFImportJob, self.job_ids[index // 2])
                    worker.process_one(db, job)
                    return job.status
                try:
                    ai.run_ai_task(db, user, "explain", f"Different content {index}")
                    return "success"
                except HTTPException as exc:
                    self.assertEqual(exc.status_code, 429)
                    self.assertGreater(int(exc.headers["Retry-After"]), 0)
                    return "limited"
        with patch.object(ai, "AI_DAILY_REQUEST_LIMIT", 3), patch.object(worker, "AI_DAILY_REQUEST_LIMIT", 3), patch.object(ai, "generate_text", side_effect=provider), patch.object(worker, "generate_text", side_effect=provider), patch.object(worker, "extract_private_pdf", return_value=("Fixture paper", False)), patch.object(worker.logger, "warning"):
            with ThreadPoolExecutor(max_workers=8) as pool:
                results = list(pool.map(attempt, range(8)))
        self.assertEqual(len(calls), 3)
        self.assertEqual(sum(result in {"success", "needs_review"} for result in results), 3)
        with Session(self.engine) as db:
            rows = db.scalars(select(AIUsageRecord)).all()
            self.assertEqual(len(rows), 3)
            self.assertTrue(all(row.status == "success" and row.request_id for row in rows))

    def test_inflight_reservation_is_durable_without_holding_network_lock(self):
        started, release = Event(), Event()
        def provider(*args, **kwargs):
            started.set()
            if not release.wait(timeout=10):
                raise AssertionError("Test provider was not released")
            return "Fixture result"
        def first():
            with Session(self.engine) as db:
                return ai.run_ai_task(db, db.get(User, self.user_id), "explain", "First")
        with patch.object(ai, "AI_DAILY_REQUEST_LIMIT", 1), patch.object(ai, "generate_text", side_effect=provider) as generate:
            with ThreadPoolExecutor(max_workers=1) as pool:
                future = pool.submit(first)
                try:
                    self.assertTrue(started.wait(timeout=10))
                    with Session(self.engine) as db:
                        self.assertEqual(db.scalar(select(AIUsageRecord)).status, "reserved")
                        with self.assertRaises(HTTPException) as caught:
                            ai.run_ai_task(db, db.get(User, self.user_id), "explain", "Second")
                        self.assertEqual(caught.exception.status_code, 429)
                finally:
                    release.set()
                self.assertFalse(future.result(timeout=10)["cached"])
            self.assertEqual(generate.call_count, 1)

    def test_existing_usage_crash_reservations_and_utc_reset_are_preserved(self):
        now = datetime(2026, 11, 16, 23, 59, tzinfo=timezone.utc)
        with Session(self.engine) as db:
            db.add(AIUsageRecord(user_id=self.user_id, provider="gemini", model="old", status="error", created_at=now))
            db.commit()
            usage_id = reserve_ai_request(db, self.user_id, model="test", limit=2, now=now)
        with Session(self.engine) as db:
            with self.assertRaises(AIBudgetExceeded):
                reserve_ai_request(db, self.user_id, model="test", limit=2, now=now)
            reserve_ai_request(db, self.other_id, model="test", limit=1, now=now)
            reserve_ai_request(db, self.user_id, model="test", limit=2, now=now + timedelta(minutes=2))
            # Completion is idempotent and cannot overwrite a finalized outcome.
            complete_ai_request(db, usage_id, status="error", duration_ms=12)
            complete_ai_request(db, usage_id, status="success", duration_ms=24)
            self.assertEqual(db.get(AIUsageRecord, usage_id).status, "error")
            self.assertEqual(db.get(AIUsageRecord, usage_id).duration_ms, 12)

    def test_provider_failure_consumes_one_slot_and_cached_output_remains_usable(self):
        with Session(self.engine) as db, patch.object(ai, "AI_DAILY_REQUEST_LIMIT", 2):
            user = db.get(User, self.user_id)
            with patch.object(ai, "generate_text", return_value="Saved result"):
                ai.run_ai_task(db, user, "explain", "Saved content")
            with patch.object(ai, "generate_text", side_effect=AIProviderError("Provider unavailable")):
                with self.assertRaises(HTTPException) as caught:
                    ai.run_ai_task(db, user, "explain", "Different content")
                self.assertEqual(caught.exception.status_code, 502)
            with patch.object(ai, "generate_text") as generate:
                result = ai.run_ai_task(db, user, "explain", "Saved content")
                self.assertTrue(result["cached"])
                self.assertEqual(result["result"], "Saved result")
                generate.assert_not_called()
                with self.assertRaises(HTTPException):
                    ai.run_ai_task(db, user, "explain", "New content")
            self.assertEqual(len(db.scalars(select(AIUsageRecord)).all()), 2)

    def test_concurrent_identical_prompts_do_not_break_cache_completion(self):
        barrier = Barrier(2)
        def provider(*args, **kwargs):
            barrier.wait(timeout=10)
            return "Concurrent result"
        def attempt(_):
            with Session(self.engine) as db:
                return ai.run_ai_task(db, db.get(User, self.user_id), "explain", "Same content")
        with patch.object(ai, "AI_DAILY_REQUEST_LIMIT", 2), patch.object(ai, "generate_text", side_effect=provider):
            with ThreadPoolExecutor(max_workers=2) as pool:
                results = list(pool.map(attempt, range(2)))
        self.assertTrue(all(result["result"] == "Concurrent result" for result in results))
        with Session(self.engine) as db:
            self.assertEqual(len(db.scalars(select(AICacheEntry)).all()), 1)
            self.assertEqual([row.status for row in db.scalars(select(AIUsageRecord)).all()], ["success", "success"])

    def test_invalid_requests_do_not_reserve_provider_budget(self):
        with Session(self.engine) as db, patch.object(ai, "generate_text") as generate:
            with self.assertRaises(HTTPException):
                ai.run_ai_task(db, db.get(User, self.user_id), "unsupported", "Fixture")
            self.assertEqual(list(db.scalars(select(AIUsageRecord))), [])
            generate.assert_not_called()
