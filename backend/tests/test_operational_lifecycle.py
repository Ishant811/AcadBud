import json
import io
import logging
import os
from pathlib import Path
import tempfile
import unittest
from datetime import date, datetime, timedelta, timezone
from unittest.mock import patch
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.core.parser_sandbox import ParserSandboxUnavailable, parser_command
from app.models import AuditEvent, AuthIdentity, PDFImportJob, PlatformAdmin, User, UserPreferences
from app.services.account_lifecycle import LifecycleError, deletion_plan, purge_account, suspend_account
from app.services.auth_sessions import record_session, register_provider_session, require_session
from app.services.pdf_job_lifecycle import claim_job, finish_job, recover_expired_jobs
from app.services.retention import retention_report, SCOPES
from app.core.logging_policy import RedactedJSONFormatter
from scripts import account_maintenance, recover_pdf_jobs
from scripts.operations_status import status_snapshot
from scripts.reconcile_deletion_storage import reconcile
from app.models import AccountDeletionCase
from app.services.deletion_operations import write_receipt


class OperationalLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.engine = create_engine("sqlite://")
        @event.listens_for(self.engine, "connect")
        def foreign_keys(connection, _):
            connection.execute("PRAGMA foreign_keys=ON")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(self.db.close)
        self.user = User(email="private-delete@example.test", full_name="Private Name", password_hash="private-hash")
        self.other = User(email="retained@example.test", password_hash="unrelated-hash")
        self.db.add_all([self.user, self.other]); self.db.flush()
        self.session = record_session(self.db, self.user, provider="legacy")
        self.db.add_all([UserPreferences(user_id=self.user.id, values={"private": "private notes"}),
                         UserPreferences(user_id=self.other.id, values={"retained": True})])
        self.path = self.root / (uuid4().hex + ".pdf")
        self.path.write_bytes(b"private PDF fixture")
        self.job = PDFImportJob(user_id=self.user.id, original_filename="private filename.pdf", storage_path=str(self.path), status="queued")
        self.db.add(self.job); self.db.commit()
        self.case = str(uuid4())

    def suspend(self):
        suspend_account(self.db, self.user.id, case_id=self.case)

    def purge(self, **kwargs):
        plan = deletion_plan(self.db, self.user.id, self.root)
        return purge_account(self.db, self.user.id, self.root, case_id=self.case,
            expected_plan=plan["plan_sha256"], services_stopped=True, external_clearance=True, **kwargs)

    def test_preview_is_redacted_and_read_only(self):
        before = self.db.query(AuditEvent).count()
        plan = deletion_plan(self.db, self.user.id, self.root)
        rendered = json.dumps(plan)
        for private in (self.user.email, self.user.full_name, self.user.password_hash, str(self.path), "private notes", "private filename"):
            self.assertNotIn(private, rendered)
        self.assertFalse(plan["deactivated"])
        self.assertEqual(self.db.query(AuditEvent).count(), before)
        self.assertTrue(self.path.exists())

    def test_suspension_revokes_sessions_and_blocks_legacy_and_provider_enrollment(self):
        self.suspend()
        self.assertIsNotNone(self.session.revoked_at)
        with self.assertRaises(HTTPException):
            require_session(self.db, self.user, provider="legacy", session_id=self.session.id)
        with self.assertRaises(HTTPException):
            record_session(self.db, self.user, provider="legacy")
        with self.assertRaises(HTTPException):
            register_provider_session(self.db, self.user, {})
        self.assertIsNone(claim_job(self.db, self.job.id))

    def test_last_platform_administrator_cannot_be_suspended(self):
        self.db.add(PlatformAdmin(user_id=self.user.id)); self.db.commit()
        with self.assertRaises(LifecycleError):
            self.suspend()
        self.assertIsNone(self.user.deactivated_at)

    def test_purge_preserves_unrelated_data_and_removes_owned_files_and_identities(self):
        self.db.add(AuthIdentity(provider="supabase", user_id=self.user.id, provider_subject=str(uuid4()),
            email_at_link=self.user.email, email_verified_at=datetime.now(timezone.utc)))
        self.db.add(AuditEvent(actor_user_id=self.other.id, action="membership.test", resource_type="user",
            resource_id=str(self.user.id), event_data={"email": self.user.email}))
        self.db.commit()
        user_id, other_id, deleted_email = self.user.id, self.other.id, self.user.email
        self.suspend()
        result = self.purge()
        self.assertFalse(result["storage_cleanup_pending"])
        self.assertTrue(result["external_completion_required"])
        self.assertIsNone(self.db.get(User, user_id))
        self.assertIsNotNone(self.db.get(User, other_id))
        self.assertEqual(self.db.get(UserPreferences, other_id).values, {"retained": True})
        self.assertFalse(self.path.exists())
        self.assertEqual(list(self.root.iterdir()), [])
        self.assertEqual(self.db.query(AuthIdentity).count(), 0)
        self.assertEqual(self.db.query(PDFImportJob).count(), 0)
        self.assertFalse(any(deleted_email in json.dumps(row.event_data) for row in self.db.scalars(select(AuditEvent))))

    def test_dependent_personal_graph_is_deleted_with_foreign_keys_enabled(self):
        from app.models import (Bookmark, Deadline, DeadlineStatus, Flashcard, FlashcardReview, PracticeAttempt,
            Program, Progress, Question, QuizAttempt, QuizAttemptQuestion, RevisionSchedule, StudyPlanItem, Subject, Topic, Unit)
        program = Program(college="Retained catalogue", branch="CSE", year=1, semester=1)
        self.db.add(program); self.db.flush()
        subject = Subject(program_id=program.id, code="KEEP101", name="Retained subject", type="theory")
        self.db.add(subject); self.db.flush()
        unit = Unit(subject_id=subject.id, number=1, title="Retained unit")
        self.db.add(unit); self.db.flush()
        topic = Topic(unit_id=unit.id, code="KEEP101-T1", name="Retained topic")
        self.db.add(topic); self.db.flush()
        question = Question(topic_id=topic.id, created_by_user_id=self.user.id, exam_year=2026,
            exam_type="end-sem", question_no="1", question_text="Retained shared question", marks=2, category="pyq")
        self.db.add(question); self.db.flush()
        card = Flashcard(user_id=self.user.id, topic_id=topic.id, front="private front", back="private back")
        attempt = QuizAttempt(user_id=self.user.id, title="private quiz", mode="mixed", total_questions=1)
        personal = Deadline(owner_id=self.user.id, created_by_id=self.user.id, title="private deadline", type="exam", source="personal", due_date=date.today())
        shared = Deadline(created_by_id=self.user.id, title="Retained deadline", type="exam", source="shared", due_date=date.today())
        self.db.add_all([card, attempt, personal, shared]); self.db.flush()
        now = datetime.now(timezone.utc)
        self.db.add_all([
            Bookmark(user_id=self.user.id, question_id=question.id), Bookmark(user_id=self.other.id, question_id=question.id),
            Progress(user_id=self.user.id, topic_id=topic.id, done=True), Progress(user_id=self.other.id, topic_id=topic.id, done=True),
            FlashcardReview(user_id=self.user.id, flashcard_id=card.id, rating="again", next_due_at=now),
            QuizAttemptQuestion(quiz_attempt_id=attempt.id, question_id=question.id, position=0, question_snapshot={"question_text": "private snapshot"}),
            PracticeAttempt(user_id=self.user.id, question_id=question.id, topic_id=topic.id, outcome="unverified", submitted_answer="private answer"),
            RevisionSchedule(user_id=self.user.id, question_id=question.id, topic_id=topic.id, due_at=now),
            StudyPlanItem(user_id=self.user.id, topic_id=topic.id, title="private plan", scheduled_for=date.today(), notes="private notes"),
            DeadlineStatus(user_id=self.user.id, deadline_id=personal.id, done=True),
            DeadlineStatus(user_id=self.other.id, deadline_id=shared.id, done=True),
        ]); self.db.commit()
        question_id, shared_id, other_id = question.id, shared.id, self.other.id
        self.suspend(); self.purge()
        for model in (FlashcardReview, Flashcard, QuizAttemptQuestion, QuizAttempt, PracticeAttempt, RevisionSchedule, StudyPlanItem):
            self.assertEqual(self.db.query(model).count(), 0)
        self.assertEqual(self.db.scalars(select(Bookmark.user_id)).all(), [other_id])
        self.assertEqual(self.db.scalars(select(Progress.user_id)).all(), [other_id])
        self.assertEqual(self.db.get(Question, question_id).question_text, "Retained shared question")
        self.assertIsNone(self.db.get(Question, question_id).created_by_user_id)
        self.assertEqual(self.db.get(Deadline, shared_id).title, "Retained deadline")
        self.assertEqual(self.db.query(DeadlineStatus).count(), 1)

    def test_changed_plan_and_missing_clearance_cannot_delete(self):
        self.suspend()
        with self.assertRaises(LifecycleError):
            purge_account(self.db, self.user.id, self.root, case_id=self.case, expected_plan="changed", services_stopped=True, external_clearance=True)
        with self.assertRaises(LifecycleError):
            purge_account(self.db, self.user.id, self.root, case_id=self.case, expected_plan="changed")
        self.assertTrue(self.path.exists())

    def test_shared_required_references_block_purge(self):
        from app.models import QuestionBankContributor
        self.db.add(QuestionBankContributor(user_id=self.other.id, granted_by_user_id=self.user.id))
        self.db.commit(); self.suspend()
        plan = deletion_plan(self.db, self.user.id, self.root)
        self.assertTrue(any(item.get("table") == "question_bank_contributors" for item in plan["blockers"]))
        with self.assertRaises(LifecycleError): self.purge()
        self.assertTrue(self.path.exists())

    def test_storage_outside_private_root_is_a_blocker(self):
        self.job.storage_path = str(self.root.parent / "outside.pdf"); self.db.commit(); self.suspend()
        self.assertTrue(any(item["reason"] == "private_storage_path_requires_review" for item in deletion_plan(self.db, self.user.id, self.root)["blockers"]))
        with self.assertRaises(LifecycleError): self.purge()

    def test_database_failure_restores_staged_pdf_and_account(self):
        self.suspend()
        user_id = self.user.id
        with patch.object(self.db, "commit", side_effect=RuntimeError("private SQL diagnostics")):
            with self.assertRaises(RuntimeError): self.purge()
        self.assertTrue(self.path.exists())
        self.assertEqual(self.path.read_bytes(), b"private PDF fixture")
        self.assertIsNotNone(self.db.get(User, user_id))
        self.assertEqual(len(list(self.root.iterdir())), 1)

    def test_interrupted_uncommitted_quarantine_can_restore_only_to_owned_empty_path(self):
        self.suspend()
        directory = self.root / (".account-purge-" + self.case); directory.mkdir()
        write_receipt(directory, self.db.get(AccountDeletionCase, self.case), [self.path.name])
        self.path.rename(directory / self.path.name)
        plan = reconcile(self.db, self.root, self.case)
        self.assertEqual(plan["action"], "restore_uncommitted_quarantine")
        self.assertFalse(self.path.exists())
        with self.assertRaises(ValueError): reconcile(self.db, self.root, self.case, apply=True, expected_plan=plan["plan_sha256"])
        reconcile(self.db, self.root, self.case, apply=True, expected_plan=plan["plan_sha256"], services_stopped=True)
        self.assertTrue(self.path.exists())
        self.assertFalse(directory.exists())

    def test_post_commit_storage_cleanup_failure_is_explicit_and_recoverable(self):
        self.suspend()
        with patch("app.services.account_lifecycle.Path.unlink", side_effect=OSError("private-storage-error")):
            result = self.purge()
        self.assertTrue(result["storage_cleanup_pending"])
        plan = reconcile(self.db, self.root, self.case)
        self.assertEqual(plan["action"], "erase_committed_quarantine")
        reconcile(self.db, self.root, self.case, apply=True, expected_plan=plan["plan_sha256"], services_stopped=True)
        self.assertEqual(list(self.root.iterdir()), [])

    def test_expired_worker_cannot_overwrite_recovered_job_or_get_a_second_claim(self):
        now = datetime.now(timezone.utc)
        from app.core import config
        token = claim_job(self.db, self.job.id, now=now - timedelta(seconds=config.PDF_WORKER_LEASE_SECONDS + 1))
        self.assertIsNotNone(token)
        self.assertIsNone(claim_job(self.db, self.job.id))
        self.assertEqual(recover_expired_jobs(self.db, now=now), 1)
        self.assertFalse(finish_job(self.db, self.job.id, token, {"status": "needs_review", "result_summary": {"private": "late"}}, now=now))
        self.db.refresh(self.job)
        self.assertEqual(self.job.status, "failed")
        self.assertIsNone(self.job.result_summary)
        self.assertEqual(recover_expired_jobs(self.db, now=now), 0)

    def test_current_worker_completes_once_and_legacy_processing_is_not_guessed(self):
        token = claim_job(self.db, self.job.id)
        self.assertTrue(finish_job(self.db, self.job.id, token, {"status": "needs_review"}))
        self.assertFalse(finish_job(self.db, self.job.id, token, {"status": "failed"}))
        self.job.status = "processing"; self.job.processing_started_at = None; self.db.commit()
        self.assertEqual(recover_expired_jobs(self.db), 0)
        self.suspend()
        with self.assertRaises(LifecycleError): self.purge()

    def test_operator_cli_defaults_to_preview_and_refuses_missing_digest(self):
        before = self.db.query(AuditEvent).count()
        with patch.object(account_maintenance, "SessionLocal", return_value=Session(self.engine)), patch.object(account_maintenance, "PDF_IMPORT_DIR", self.root), patch("sys.stdout", new_callable=io.StringIO) as output:
            self.assertEqual(account_maintenance.main(["suspend", "--user-id", str(self.user.id)]), 0)
        self.assertEqual(json.loads(output.getvalue())["mode"], "preview_only")
        self.assertEqual(self.db.query(AuditEvent).count(), before)
        with patch.object(account_maintenance, "SessionLocal", return_value=Session(self.engine)), patch.object(account_maintenance, "PDF_IMPORT_DIR", self.root), patch("sys.stdout", new_callable=io.StringIO):
            self.assertEqual(account_maintenance.main(["suspend", "--user-id", str(self.user.id), "--case-id", self.case, "--apply"]), 2)
        self.db.refresh(self.user)
        self.assertIsNone(self.user.deactivated_at)

    def test_legacy_recovery_requires_stopped_worker_confirmation_and_current_plan(self):
        self.job.status = "processing"; self.db.commit()
        plan, _, _ = recover_pdf_jobs.recovery_plan(self.db, True)
        self.assertEqual(plan["job_count"], 1)
        with patch.object(recover_pdf_jobs, "SessionLocal", return_value=Session(self.engine)), patch("sys.stdout", new_callable=io.StringIO):
            self.assertEqual(recover_pdf_jobs.main(["--include-unleased", "--apply", "--plan-sha256", plan["plan_sha256"]]), 2)
        with patch.object(recover_pdf_jobs, "SessionLocal", return_value=Session(self.engine)), patch("sys.stdout", new_callable=io.StringIO):
            self.assertEqual(recover_pdf_jobs.main(["--include-unleased", "--apply", "--confirm-workers-stopped", "--plan-sha256", plan["plan_sha256"]]), 0)
        self.db.refresh(self.job)
        self.assertEqual(self.job.status, "failed")

    def test_status_check_reports_aggregate_alerts_without_private_values(self):
        now = datetime.now(timezone.utc)
        self.job.created_at = now - timedelta(seconds=400); self.db.commit()
        (self.root / (".account-purge-" + self.case)).mkdir()
        snapshot = status_snapshot(self.db, self.root, now=now, min_free_mib=0)
        self.assertIn("pdf_backlog_age", snapshot["alerts"])
        self.assertIn("deletion_quarantine_requires_reconciliation", snapshot["alerts"])
        rendered = json.dumps(snapshot)
        for private in (self.user.email, str(self.path), self.job.original_filename):
            self.assertNotIn(private, rendered)


class RetentionAndSandboxTests(unittest.TestCase):
    def test_structured_logging_drops_arguments_unknown_messages_and_exception_details(self):
        record = logging.LogRecord("acadbud.http", logging.ERROR, "", 0, "Request failed", ("private-token",),
            (RuntimeError, RuntimeError("private-password"), None))
        record.authorization = "Bearer private-token"
        record.route = "/imports/pdf/{job_id}/review"
        record.method, record.status, record.duration_ms = "POST", 500, 3
        result = RedactedJSONFormatter().format(record)
        self.assertNotIn("private", result)
        self.assertEqual(json.loads(result)["route"], record.route)
        record.msg = "Sensitive provider text: private-token"
        self.assertEqual(json.loads(RedactedJSONFormatter().format(record))["event"], "Service event")
        record.route = "/private-email@example.test?password=value"
        self.assertNotIn("route", json.loads(RedactedJSONFormatter().format(record)))

    def test_retention_uses_completion_date_and_flags_overdue_unerased_scopes(self):
        completed = datetime(2026, 1, 1, tzinfo=timezone.utc)
        case = {"case_id": str(uuid4()), "completed_at": completed.isoformat(), "scopes": {
            name: {"verified": True, "expires_at": (completed + timedelta(days=90)).isoformat(), "erased": False} for name in SCOPES}}
        self.assertEqual(retention_report(case, now=completed + timedelta(days=89))["overdue_scopes"], [])
        self.assertEqual(len(retention_report(case, now=completed + timedelta(days=91))["overdue_scopes"]), len(SCOPES))
        case["scopes"]["backups"]["expires_at"] = (completed + timedelta(days=91)).isoformat()
        with self.assertRaises(ValueError): retention_report(case, now=completed + timedelta(days=1))
        case["scopes"].pop("backups")
        with self.assertRaises(ValueError): retention_report(case)

    def test_production_parser_cannot_fall_back_to_unsandboxed_process(self):
        with patch.dict(os.environ, {"APP_ENV": "production", "PARSER_SANDBOX_MODE": "process"}):
            with self.assertRaises(ParserSandboxUnavailable): parser_command("pdf_extraction")
        with patch.dict(os.environ, {"APP_ENV": "production", "PARSER_SANDBOX_MODE": "bubblewrap"}), patch("app.core.parser_sandbox.sys.platform", "win32"):
            with self.assertRaises(ParserSandboxUnavailable): parser_command("image_validation")

    def test_linux_command_binds_only_parser_runtime_and_single_source(self):
        with patch.dict(os.environ, {"APP_ENV": "production", "PARSER_SANDBOX_MODE": "bubblewrap"}), patch("app.core.parser_sandbox.sys.platform", "linux"), patch("app.core.parser_sandbox.Path.is_file", return_value=True):
            command, source = parser_command("pdf_extraction", source=Path("one.pdf"))
        self.assertEqual(source, "/input.pdf")
        self.assertIn("--unshare-all", command)
        self.assertIn("--clearenv", command)
        self.assertIn("-I", command)
        bindings = [command[index+1] for index, value in enumerate(command) if value in {"--ro-bind", "--ro-bind-try"}]
        self.assertNotIn(str(Path(__file__).resolve().parents[1]), bindings)
        self.assertNotIn(str(Path("one.pdf").resolve().parent), bindings)


if __name__ == "__main__":
    unittest.main()
