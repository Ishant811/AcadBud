"""Account deletion, quarantine and uncertain-commit recovery regressions."""
import unittest
from unittest.mock import patch
from uuid import uuid4
from sqlalchemy import delete
from sqlalchemy.orm import Session
import test_operational_lifecycle as operational
from app.models import AccountDeletionCase, AuditEvent, User
from app.services.account_lifecycle import LifecycleError, suspend_account
from app.services.deletion_operations import write_receipt
from scripts.reconcile_deletion_storage import reconcile


class DeletionRecoveryTests(unittest.TestCase):
    setUp = operational.OperationalLifecycleTests.setUp
    suspend = operational.OperationalLifecycleTests.suspend
    purge = operational.OperationalLifecycleTests.purge

    def test_completed_case_cannot_be_reused_for_another_account_or_purge(self):
        self.suspend(); self.purge()
        operation = self.db.get(AccountDeletionCase, self.case)
        self.assertEqual(operation.state, "completed")
        self.assertIsNone(operation.user_id)
        with self.assertRaises(LifecycleError):
            suspend_account(self.db, self.other.id, case_id=self.case)
        self.assertIsNone(self.other.deactivated_at)

    def test_case_uniqueness_survives_reused_sqlite_user_id(self):
        # An old audit marker and recycled numeric user ID must not identify a new operation.
        self.db.execute(delete(User).where(User.id == self.other.id)); self.db.commit()
        original_id = self.user.id
        self.suspend(); self.purge()
        self.db.expunge_all()
        replacement = User(email="replacement@example.test", password_hash="fixture")
        self.db.add(replacement); self.db.commit()
        self.assertEqual(replacement.id, original_id)
        with self.assertRaises(LifecycleError): suspend_account(self.db, replacement.id, case_id=self.case)

    def test_legacy_case_or_quarantine_without_operation_evidence_fails_closed(self):
        legacy = str(uuid4())
        self.db.add(AuditEvent(action="account.structured_data_removed", resource_type="account_deletion", resource_id=legacy))
        self.db.commit()
        with self.assertRaises(LifecycleError): suspend_account(self.db, self.user.id, case_id=legacy)
        self.suspend()
        directory = self.root / (".account-purge-" + self.case); directory.mkdir()
        self.path.rename(directory / self.path.name)
        with self.assertRaises(ValueError): reconcile(self.db, self.root, self.case)
        self.assertTrue((directory / self.path.name).exists())

    def test_committed_but_unacknowledged_deletion_keeps_files_for_fresh_reconciliation(self):
        self.suspend(); user_id = self.user.id
        actual_commit = self.db.commit; calls = 0
        def lose_final_acknowledgment():
            nonlocal calls
            calls += 1
            actual_commit()
            if calls == 2: raise RuntimeError("simulated acknowledgment loss")
        with patch.object(self.db, "commit", side_effect=lose_final_acknowledgment):
            with self.assertRaisesRegex(LifecycleError, "uncertain"): self.purge()
        self.assertIsNone(self.db.get(User, user_id))
        self.assertFalse(self.path.exists())
        directory = self.root / (".account-purge-" + self.case)
        self.assertTrue((directory / self.path.name).exists())
        with Session(self.engine) as fresh:
            plan = reconcile(fresh, self.root, self.case)
            self.assertEqual(plan["action"], "erase_committed_quarantine")
            reconcile(fresh, self.root, self.case, apply=True, expected_plan=plan["plan_sha256"], services_stopped=True)
        self.assertFalse(directory.exists())

    def test_uncommitted_commit_error_waits_for_fresh_reconciliation_before_restore(self):
        self.suspend(); actual_commit = self.db.commit; calls = 0
        def fail_final_commit():
            nonlocal calls
            calls += 1
            if calls == 2: raise RuntimeError("simulated pre-commit failure")
            actual_commit()
        with patch.object(self.db, "commit", side_effect=fail_final_commit):
            with self.assertRaisesRegex(LifecycleError, "uncertain"): self.purge()
        self.assertFalse(self.path.exists())
        with Session(self.engine) as fresh:
            plan = reconcile(fresh, self.root, self.case)
            self.assertEqual(plan["action"], "restore_uncommitted_quarantine")
            reconcile(fresh, self.root, self.case, apply=True, expected_plan=plan["plan_sha256"], services_stopped=True)
        self.assertTrue(self.path.exists())

    def test_unavailable_outcome_and_mismatched_receipt_never_mutate_storage(self):
        self.suspend()
        operation = self.db.get(AccountDeletionCase, self.case)
        directory = self.root / (".account-purge-" + self.case); directory.mkdir()
        write_receipt(directory, operation, [self.path.name])
        self.path.rename(directory / self.path.name)
        with Session(self.engine) as fresh, patch.object(fresh, "scalar", side_effect=RuntimeError("database unavailable")):
            with self.assertRaises(RuntimeError): reconcile(fresh, self.root, self.case, apply=True, services_stopped=True)
        self.assertTrue((directory / self.path.name).exists())
        operation.operation_id = str(uuid4()); self.db.commit()
        with self.assertRaises(ValueError): reconcile(self.db, self.root, self.case)
        self.assertTrue((directory / self.path.name).exists())

    def test_pre_commit_statement_failure_restores_known_uncommitted_storage(self):
        self.suspend(); execute = self.db.execute
        def fail_delete(statement, *args, **kwargs):
            if getattr(statement, "is_delete", False): raise RuntimeError("simulated statement failure")
            return execute(statement, *args, **kwargs)
        with patch.object(self.db, "execute", side_effect=fail_delete):
            with self.assertRaises(RuntimeError): self.purge()
        self.assertTrue(self.path.exists())
        self.assertFalse((self.root / (".account-purge-" + self.case)).exists())

    def test_receipt_too_large_for_recovery_is_refused_before_writing(self):
        self.suspend()
        directory = self.root / (".account-purge-" + self.case); directory.mkdir()
        names = [f"{index:032x}.pdf" for index in range(30000)]
        with self.assertRaisesRegex(ValueError, "recovery bound"):
            write_receipt(directory, self.db.get(AccountDeletionCase, self.case), names)
        self.assertEqual(list(directory.iterdir()), [])
        self.assertTrue(self.path.exists())
