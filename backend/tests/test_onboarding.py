import hashlib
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
from app.models import AppSetting, AuditEvent, AuthIdentity, ClassMembership, College, Cohort, FacultyAssignment, OnboardingInvitation, PlatformAdmin, Program, Subject, User
from app.routers.admin_scopes import create_invitation, revoke_invitation
from app.routers.auth import register
from app.schemas.onboarding import InvitationCreate
from app.schemas.auth import RegisterIn
from app.services.invitation_email import InvitationDelivery


class OnboardingInvitationTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.admin = User(email="admin@example.com", password_hash="x")
        self.db.add(self.admin)
        self.db.flush()
        self.db.add(PlatformAdmin(user_id=self.admin.id))
        self.college = College(name="Invitation College", slug="invitation-college")
        self.db.add(self.college)
        self.db.flush()
        self.cohort = Cohort(college_id=self.college.id, branch="CSE", admission_year=2026)
        program = Program(college="Shared Catalog", branch="CSE", year=1, semester=1)
        self.db.add_all([self.cohort, program])
        self.db.flush()
        self.subject = Subject(program_id=program.id, code="INV101", name="Intro", type="theory")
        self.db.add(self.subject)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_existing_email_requires_explicit_account_upgrade(self):
        with self.assertRaises(HTTPException) as error:
            create_invitation(InvitationCreate(email=self.admin.email, cohort_id=self.cohort.id), self.admin, self.db)
        self.assertEqual(error.exception.status_code, 409)
        self.assertEqual(len(list(self.db.scalars(select(OnboardingInvitation)))), 0)

    def test_email_attempt_follows_commit_and_failure_preserves_manual_invitation(self):
        events = []
        original_commit = self.db.commit
        def committed():
            original_commit()
            events.append("commit")
        def send(invitation, token):
            self.assertEqual(events, ["commit"])
            self.assertEqual(invitation.token_hash, hashlib.sha256(token.encode()).hexdigest())
            return InvitationDelivery("unconfirmed", "Copy the token to share manually.")
        with patch.object(self.db, "commit", side_effect=committed), patch("app.routers.admin_scopes.deliver_invitation_email", side_effect=send) as email:
            result = create_invitation(InvitationCreate(email="mail-failure@example.com", cohort_id=self.cohort.id), self.admin, self.db)
        email.assert_called_once()
        self.assertEqual(result.delivery_status, "unconfirmed")
        self.assertTrue(result.invitation_token)
        self.assertIsNotNone(self.db.get(OnboardingInvitation, result.id))

    def test_failed_invitation_commit_never_sends_an_email(self):
        from sqlalchemy.exc import IntegrityError
        with patch.object(self.db, "commit", side_effect=IntegrityError("fixture", {}, Exception("fixture"))), patch("app.routers.admin_scopes.deliver_invitation_email") as email:
            with self.assertRaises(HTTPException) as error:
                create_invitation(InvitationCreate(email="not-committed@example.com", cohort_id=self.cohort.id), self.admin, self.db)
        self.assertEqual(error.exception.status_code, 409)
        email.assert_not_called()
        self.assertIsNone(self.db.scalar(select(OnboardingInvitation).where(OnboardingInvitation.email == "not-committed@example.com")))

    def test_admin_can_issue_upgrade_under_approval_policy_without_changing_access(self):
        self.db.add(AppSetting(key="registration_mode", value="approval_required"))
        self.db.commit()
        result = create_invitation(InvitationCreate(email=self.admin.email, cohort_id=self.cohort.id, account_upgrade=True), self.admin, self.db)
        self.assertTrue(result.account_upgrade)
        self.assertTrue(result.invitation_token.startswith("upgrade_"))
        self.assertIsNotNone(self.db.get(PlatformAdmin, self.admin.id))
        self.assertEqual(len(list(self.db.scalars(select(ClassMembership)))), 0)
        event = self.db.scalar(select(AuditEvent).where(AuditEvent.action == "onboarding_invitation.created"))
        self.assertTrue(event.event_data["account_upgrade"])
        self.assertNotIn(result.invitation_token, str(event.event_data))

    def test_upgrade_requires_existing_active_unlinked_local_account(self):
        for email in ("missing@example.com", self.admin.email):
            if email == self.admin.email:
                self.admin.deactivated_at = datetime.now(timezone.utc)
                self.db.commit()
            with self.assertRaises(HTTPException) as error:
                create_invitation(InvitationCreate(email=email, cohort_id=self.cohort.id, account_upgrade=True), self.admin, self.db)
            self.assertEqual(error.exception.status_code, 409)
        self.admin.deactivated_at = None
        self.db.add(AuthIdentity(user_id=self.admin.id, provider="supabase", provider_subject="already-linked", email_at_link=self.admin.email, email_verified_at=datetime.now(timezone.utc)))
        self.db.commit()
        with self.assertRaises(HTTPException) as error:
            create_invitation(InvitationCreate(email=self.admin.email, cohort_id=self.cohort.id, account_upgrade=True), self.admin, self.db)
        self.assertEqual(error.exception.status_code, 409)

    def test_upgrade_creation_is_platform_admin_only(self):
        student = User(email="upgrade-student@example.com", password_hash="x")
        self.db.add(student)
        self.db.commit()
        with self.assertRaises(HTTPException) as error:
            create_invitation(InvitationCreate(email=student.email, cohort_id=self.cohort.id, account_upgrade=True), student, self.db)
        self.assertEqual(error.exception.status_code, 403)

    def test_upgrade_cannot_assign_a_privileged_role(self):
        from pydantic import ValidationError
        with self.assertRaises(ValidationError):
            InvitationCreate(email=self.admin.email, cohort_id=self.cohort.id, role="cr", account_upgrade=True)

    def test_invitation_token_is_hashed_and_redeem_assigns_student(self):
        result = create_invitation(InvitationCreate(email="new@example.com", role="student", cohort_id=self.cohort.id), self.admin, self.db)
        stored = self.db.get(OnboardingInvitation, result.id)
        self.assertNotEqual(stored.token_hash, result.invitation_token)
        self.assertEqual(len(stored.token_hash), 64)
        with patch("app.routers.auth.hash_password", return_value="hashed"), patch("app.routers.auth.create_access_token", return_value="jwt"):
            response = register(RegisterIn(email="new@example.com", password="very-secure-password", invitation_token=result.invitation_token), self.db)
        self.assertEqual(response.access_token, "jwt")
        user = self.db.scalars(select(User).where(User.email == "new@example.com")).one()
        membership = self.db.scalars(select(ClassMembership).where(ClassMembership.user_id == user.id)).one()
        self.assertEqual(membership.cohort_id, self.cohort.id)
        self.assertEqual(membership.role, "student")
        self.assertEqual(user.college_id, self.college.id)
        self.assertIsNotNone(stored.used_at)
        self.assertTrue(self.db.scalar(select(AuditEvent.id).where(AuditEvent.action == "onboarding_invitation.redeemed")))

    def test_invitation_email_must_match_and_token_is_single_use(self):
        result = create_invitation(InvitationCreate(email="new@example.com", cohort_id=self.cohort.id), self.admin, self.db)
        with patch("app.routers.auth.hash_password", return_value="hashed"):
            with self.assertRaises(HTTPException) as mismatch:
                register(RegisterIn(email="other@example.com", password="very-secure-password", invitation_token=result.invitation_token), self.db)
            self.assertEqual(mismatch.exception.status_code, 400)
            with patch("app.routers.auth.create_access_token", return_value="jwt"):
                register(RegisterIn(email="new@example.com", password="very-secure-password", invitation_token=result.invitation_token), self.db)
                with self.assertRaises(HTTPException) as used:
                    register(RegisterIn(email="second@example.com", password="very-secure-password", invitation_token=result.invitation_token), self.db)
                self.assertEqual(used.exception.status_code, 400)

    def test_expired_invitation_is_rejected(self):
        result = create_invitation(InvitationCreate(email="expired@example.com", cohort_id=self.cohort.id), self.admin, self.db)
        invitation = self.db.get(OnboardingInvitation, result.id)
        invitation.expires_at = datetime.now(timezone.utc) - timedelta(days=1)
        self.db.commit()
        with patch("app.routers.auth.hash_password", return_value="hashed"):
            with self.assertRaises(HTTPException) as error:
                register(RegisterIn(email="expired@example.com", password="very-secure-password", invitation_token=result.invitation_token), self.db)
        self.assertEqual(error.exception.status_code, 400)
        self.assertIsNone(self.db.scalars(select(User.id).where(User.email == "expired@example.com")).first())

    def test_faculty_invitation_creates_only_explicit_subject_assignment(self):
        result = create_invitation(InvitationCreate(email="faculty@example.com", role="faculty", cohort_id=self.cohort.id, subject_id=self.subject.id), self.admin, self.db)
        with patch("app.routers.auth.hash_password", return_value="hashed"), patch("app.routers.auth.create_access_token", return_value="jwt"):
            register(RegisterIn(email="faculty@example.com", password="very-secure-password", invitation_token=result.invitation_token), self.db)
        faculty = self.db.scalars(select(User).where(User.email == "faculty@example.com")).one()
        assignment = self.db.scalars(select(FacultyAssignment).where(FacultyAssignment.user_id == faculty.id)).one()
        self.assertEqual(assignment.cohort_id, self.cohort.id)
        self.assertEqual(assignment.subject_id, self.subject.id)
        self.assertEqual(faculty.college_id, self.college.id)

    def test_only_platform_admin_can_issue_invites(self):
        student = User(email="regular@example.com", password_hash="x")
        self.db.add(student)
        self.db.commit()
        with self.assertRaises(HTTPException) as error:
            create_invitation(InvitationCreate(email="new@example.com", cohort_id=self.cohort.id), student, self.db)
        self.assertEqual(error.exception.status_code, 403)


if __name__ == "__main__":
    unittest.main()
