import hashlib
import importlib.util
import sys
import types
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

if "bcrypt" not in sys.modules and importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from app.core.database import Base
from app.models import AppSetting, BetaAccessRequest, ClassMembership, Cohort, College, OnboardingInvitation, PlatformAdmin, User
from app.routers.auth import register
from app.routers.admin_scopes import create_invitation
from app.routers.beta import (
    create_beta_access_request,
    decide_beta_access_request,
    public_access_policy,
    update_access_policy,
)
from app.schemas.auth import RegisterIn
from app.schemas.beta import BetaAccessDecisionIn, BetaAccessRequestIn, RegistrationPolicyIn
from app.schemas.onboarding import InvitationCreate
from app.services.invitation_email import InvitationDelivery


class BetaAccessTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.admin = User(email="admin@acadbud.test", password_hash="hashed")
        self.db.add(self.admin)
        self.db.flush()
        self.db.add(PlatformAdmin(user_id=self.admin.id))
        self.college = College(name="Beta College", slug="beta-college")
        self.db.add(self.college)
        self.db.flush()
        self.cohort = Cohort(college_id=self.college.id, branch="CSE", admission_year=2026)
        self.db.add(self.cohort)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_policy_defaults_to_invite_only_and_admin_can_open_registration(self):
        self.assertEqual(public_access_policy(self.db).registration_mode, "invite_only")
        updated = update_access_policy(RegistrationPolicyIn(registration_mode="open"), self.admin, self.db)
        self.assertEqual(updated.registration_mode, "open")
        self.assertEqual(self.db.get(AppSetting, "registration_mode").value, "open")

    def test_approval_required_mode_only_issues_invites_after_request_approval(self):
        update_access_policy(RegistrationPolicyIn(registration_mode="approval_required"), self.admin, self.db)
        with self.assertRaises(HTTPException) as error:
            create_invitation(InvitationCreate(email="manual@example.com", cohort_id=self.cohort.id), self.admin, self.db)
        self.assertEqual(error.exception.status_code, 403)
        self.assertEqual(public_access_policy(self.db).registration_mode, "approval_required")

    def test_invite_only_rejects_direct_registration_without_token(self):
        with patch("app.routers.auth.hash_password", return_value="hashed"):
            with self.assertRaises(HTTPException) as error:
                register(RegisterIn(email="visitor@example.com", password="very-secure-password"), self.db)
        self.assertEqual(error.exception.status_code, 403)
        self.assertIsNone(self.db.scalars(select(User).where(User.email == "visitor@example.com")).first())

    def test_open_registration_allows_student_signup_without_granting_class_access(self):
        update_access_policy(RegistrationPolicyIn(registration_mode="open"), self.admin, self.db)
        with patch("app.routers.auth.hash_password", return_value="hashed"), patch("app.routers.auth.create_access_token", return_value="jwt"):
            response = register(RegisterIn(email="open-student@example.com", password="very-secure-password"), self.db)
        self.assertEqual(response.access_token, "jwt")
        student = self.db.scalars(select(User).where(User.email == "open-student@example.com")).one()
        self.assertEqual(student.role, "student")
        self.assertIsNone(student.college_id)
        self.assertIsNone(self.db.scalars(select(ClassMembership).where(ClassMembership.user_id == student.id)).first())

    def test_public_request_approval_issues_single_use_email_bound_invitation(self):
        received = create_beta_access_request(
            BetaAccessRequestIn(full_name="Beta Student", email="student@example.com", cohort_id=self.cohort.id, note="Testing AcadBud"),
            self.db,
        )
        self.assertEqual(received["status"], "received")
        request = self.db.scalars(select(BetaAccessRequest).where(BetaAccessRequest.email == "student@example.com")).one()
        decision = decide_beta_access_request(request.id, BetaAccessDecisionIn(decision="approved"), self.admin, self.db)
        self.assertEqual(decision["status"], "approved")
        self.assertIn("invitation_token", decision)
        invitation = self.db.get(OnboardingInvitation, decision["invitation_id"])
        self.assertEqual(invitation.email, "student@example.com")
        self.assertEqual(invitation.token_hash, hashlib.sha256(decision["invitation_token"].encode()).hexdigest())
        self.assertNotEqual(invitation.token_hash, decision["invitation_token"])
        with patch("app.routers.auth.hash_password", return_value="hashed"), patch("app.routers.auth.create_access_token", return_value="jwt"):
            register(RegisterIn(email="student@example.com", password="very-secure-password", invitation_token=decision["invitation_token"]), self.db)
        student = self.db.scalars(select(User).where(User.email == "student@example.com")).one()
        membership = self.db.scalars(select(ClassMembership).where(ClassMembership.user_id == student.id)).one()
        self.assertEqual(membership.cohort_id, self.cohort.id)
        self.assertIsNotNone(invitation.used_at)

    def test_duplicate_pending_request_is_not_duplicated(self):
        body = BetaAccessRequestIn(full_name="Beta Student", email="student@example.com", cohort_id=self.cohort.id)
        first = create_beta_access_request(body, self.db)
        second = create_beta_access_request(body, self.db)
        self.assertEqual(first["status"], second["status"])
        rows = list(self.db.scalars(select(BetaAccessRequest).where(BetaAccessRequest.email == "student@example.com")))
        self.assertEqual(len(rows), 1)

    def test_approval_commits_before_email_and_preserves_token_on_delivery_failure(self):
        create_beta_access_request(BetaAccessRequestIn(full_name="Mail Student", email="mail@example.com", cohort_id=self.cohort.id), self.db)
        request = self.db.scalar(select(BetaAccessRequest).where(BetaAccessRequest.email == "mail@example.com"))
        events = []
        original_commit = self.db.commit
        def committed():
            original_commit()
            events.append("commit")
        def send(invitation, token):
            self.assertEqual(events, ["commit"])
            self.assertEqual(request.status, "approved")
            self.assertEqual(invitation.token_hash, hashlib.sha256(token.encode()).hexdigest())
            return InvitationDelivery("unconfirmed", "Copy the token to share manually.")
        with patch.object(self.db, "commit", side_effect=committed), patch("app.services.invitation_email.deliver_invitation_email", side_effect=send) as email:
            result = decide_beta_access_request(request.id, BetaAccessDecisionIn(decision="approved"), self.admin, self.db)
        email.assert_called_once()
        self.assertEqual(result["delivery_status"], "unconfirmed")
        self.assertTrue(result["invitation_token"])
        self.assertIsNotNone(self.db.get(OnboardingInvitation, result["invitation_id"]))

    def test_rejected_request_never_sends_email(self):
        create_beta_access_request(BetaAccessRequestIn(full_name="Review Student", email="review@example.com", cohort_id=self.cohort.id), self.db)
        request = self.db.scalar(select(BetaAccessRequest).where(BetaAccessRequest.email == "review@example.com"))
        with patch("app.services.invitation_email.deliver_invitation_email") as email:
            result = decide_beta_access_request(request.id, BetaAccessDecisionIn(decision="rejected"), self.admin, self.db)
        email.assert_not_called()
        self.assertNotIn("invitation_token", result)


if __name__ == "__main__":
    unittest.main()
