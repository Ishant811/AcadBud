"""Verified Supabase identities become app users only through the backend policy."""
import hashlib
import importlib.util
import secrets
import sys
import types
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from uuid import uuid4, uuid5, NAMESPACE_URL

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

if "bcrypt" not in sys.modules and importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from app.core import config
from app.core.database import Base
from app.models import (
    AppSetting,
    AuditEvent,
    AuthIdentity,
    ClassMembership,
    Cohort,
    College,
    FacultyAssignment,
    OnboardingInvitation,
    PlatformAdmin,
    User,
)
from app.routers.auth import bootstrap_supabase_identity
from app.routers.admin_scopes import create_invitation
from app.schemas.onboarding import InvitationCreate
from app.schemas.auth import SupabaseIdentityBootstrapIn


class SupabaseProvisioningTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.old_auth_mode = config.AUTH_MODE
        config.AUTH_MODE = "supabase"
        self.admin = User(email="admin@example.test", password_hash="admin-hash")
        self.db.add(self.admin)
        self.db.flush()
        self.db.add(PlatformAdmin(user_id=self.admin.id))
        self.college = College(name="Provisioning College", slug="provisioning-college")
        self.db.add(self.college)
        self.db.flush()
        self.cohort = Cohort(college_id=self.college.id, branch="CSE", admission_year=2026)
        self.db.add(self.cohort)
        self.db.commit()
        self.subject = str(uuid4())
        self.credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials="mock-token")

    def tearDown(self):
        config.AUTH_MODE = self.old_auth_mode
        self.db.close()
        self.engine.dispose()

    def _invite(self, email="student@example.com", role="student", subject_id=None, expires_in_days=7):
        raw_token = secrets.token_urlsafe(32)
        invitation = OnboardingInvitation(
            email=email,
            token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
            role=role,
            cohort_id=self.cohort.id,
            subject_id=subject_id,
            created_by_user_id=self.admin.id,
            expires_at=datetime.now(timezone.utc) + timedelta(days=expires_in_days),
        )
        self.db.add(invitation)
        self.db.commit()
        return raw_token, invitation

    def _bootstrap(self, *, subject=None, email="student@example.com", token_email=None, invitation_token=None, provider_invitation_token=None, legacy_password=None, full_name="  Test   Student  "):
        auth_subject = subject or self.subject
        metadata = {"full_name": full_name} if full_name is not None else {}
        if provider_invitation_token is not None:
            metadata["acadbud_invitation_token"] = provider_invitation_token
        profile = {
            "id": auth_subject,
            "email": email,
            "email_confirmed_at": datetime.now(timezone.utc).isoformat(),
            "user_metadata": metadata,
        }
        with patch("app.routers.auth.decode_supabase_access_token", return_value={"sub": auth_subject, "email": token_email or email, "session_id": str(uuid5(NAMESPACE_URL, auth_subject)), "amr": [{"method": "password", "timestamp": int(datetime.now(timezone.utc).timestamp())}]}), patch(
            "app.routers.auth.get_verified_supabase_user", return_value=profile
        ):
            return bootstrap_supabase_identity(
                SupabaseIdentityBootstrapIn(
                    legacy_password=legacy_password,
                    invitation_token=invitation_token,
                ),
                self.credentials,
                self.db,
            )

    def test_jwt_email_must_match_the_verified_provider_profile(self):
        with self.assertRaises(HTTPException) as error:
            self._bootstrap(token_email="different@example.com")
        self.assertEqual(error.exception.status_code, 401)
        self.assertIsNone(self.db.scalars(select(User).where(User.email == "student@example.com")).first())

    def _upgrade_invitation(self):
        target = User(email="legacy-upgrade@example.com", password_hash="previous-hash", full_name="Existing Name", role="cr", college_id=self.college.id)
        self.db.add(target)
        self.db.flush()
        self.db.add(ClassMembership(user_id=target.id, cohort_id=self.cohort.id, role="cr", is_active=True))
        self.db.commit()
        invite = create_invitation(InvitationCreate(email=target.email, cohort_id=self.cohort.id, account_upgrade=True), self.admin, self.db)
        return target, invite

    def test_upgrade_retains_user_id_roles_profile_and_membership(self):
        target, invite = self._upgrade_invitation()
        original_id = target.id
        with patch("app.services.auth_identity.verify_password", return_value=True) as proof:
            result = self._bootstrap(email=target.email, invitation_token=invite.invitation_token, legacy_password="previous-password")
        proof.assert_called_once_with("previous-password", "previous-hash")
        self.assertEqual(result["id"], original_id)
        self.db.refresh(target)
        self.assertEqual((target.role, target.full_name, target.college_id), ("cr", "Existing Name", self.college.id))
        memberships = list(self.db.scalars(select(ClassMembership).where(ClassMembership.user_id == original_id)))
        self.assertEqual([(row.cohort_id, row.role) for row in memberships], [(self.cohort.id, "cr")])
        self.assertIsNotNone(self.db.get(OnboardingInvitation, invite.id).used_at)
        # Repeated provider bootstrap neither duplicates access nor reuses a grant.
        self.assertEqual(self._bootstrap(email=target.email, invitation_token=invite.invitation_token)["id"], original_id)
        self.assertEqual(len(list(self.db.scalars(select(AuthIdentity).where(AuthIdentity.user_id == original_id)))), 1)

    def test_upgrade_email_and_invitation_do_not_replace_old_password_proof(self):
        target, invite = self._upgrade_invitation()
        for password in (None, "wrong-password"):
            with patch("app.services.auth_identity.verify_password", return_value=False):
                with self.assertRaises(HTTPException) as error:
                    self._bootstrap(email=target.email, invitation_token=invite.invitation_token, legacy_password=password)
            self.assertEqual(error.exception.status_code, 409)
            self.assertIsNone(self.db.get(OnboardingInvitation, invite.id).used_at)
            self.assertIsNone(self.db.scalar(select(AuthIdentity).where(AuthIdentity.user_id == target.id)))

    def test_upgrade_cannot_create_a_new_profile_after_original_account_is_removed(self):
        from app.routers.auth import register
        from app.schemas.auth import RegisterIn
        target, invite = self._upgrade_invitation()
        email = target.email
        self.db.query(ClassMembership).filter_by(user_id=target.id).delete()
        self.db.delete(target)
        self.db.commit()
        with self.assertRaises(HTTPException) as error:
            self._bootstrap(email=email, invitation_token=invite.invitation_token)
        self.assertEqual(error.exception.status_code, 403)
        with patch("app.routers.auth.config.AUTH_MODE", "hybrid"):
            with self.assertRaises(HTTPException) as error:
                register(RegisterIn(email=email, password="new-private-password", invitation_token=invite.invitation_token), self.db)
        self.assertEqual(error.exception.status_code, 403)
        self.assertIsNone(self.db.scalar(select(User).where(User.email == email)))
        self.assertEqual(len(list(self.db.scalars(select(AuthIdentity)))), 0)

    def test_invited_student_is_provisioned_with_existing_internal_id_model(self):
        token, invitation = self._invite()
        response = self._bootstrap(invitation_token=token)

        user = self.db.scalars(select(User).where(User.email == "student@example.com")).one()
        identity = self.db.scalars(select(AuthIdentity).where(AuthIdentity.provider_subject == self.subject)).one()
        membership = self.db.scalars(select(ClassMembership).where(ClassMembership.user_id == user.id)).one()
        self.assertEqual(response["id"], user.id)
        self.assertEqual(response["full_name"], "Test Student")
        self.assertEqual(user.full_name, "Test Student")
        self.assertIsNone(user.password_hash)
        self.assertEqual(user.college_id, self.college.id)
        self.assertEqual(identity.user_id, user.id)
        self.assertEqual(membership.cohort_id, self.cohort.id)
        self.assertEqual(membership.role, "student")
        self.assertIsNotNone(self.db.get(OnboardingInvitation, invitation.id).used_at)
        self.assertEqual(len(list(self.db.scalars(select(AuditEvent).where(AuditEvent.action == "auth_identity.provisioned")))), 1)

    def test_invitation_metadata_fallback_supports_confirmation_opened_in_another_tab(self):
        self.db.add(AppSetting(key="registration_mode", value="invite_only"))
        self.db.commit()
        token, invitation = self._invite()
        # No request-body token represents an email-link callback in a new tab,
        # where the original tab's sessionStorage isn't available.
        response = self._bootstrap(provider_invitation_token=token)
        user = self.db.get(User, response["id"])
        membership = self.db.scalars(select(ClassMembership).where(ClassMembership.user_id == user.id)).one()
        self.assertEqual(user.email, "student@example.com")
        self.assertEqual(membership.cohort_id, self.cohort.id)
        self.assertIsNotNone(self.db.get(OnboardingInvitation, invitation.id).used_at)

    def test_oversized_provider_invitation_metadata_is_not_used(self):
        self.db.add(AppSetting(key="registration_mode", value="invite_only"))
        self.db.commit()
        with self.assertRaises(HTTPException) as error:
            self._bootstrap(provider_invitation_token="x" * 257)
        self.assertEqual(error.exception.status_code, 403)
        self.assertIsNone(self.db.scalars(select(User).where(User.email == "student@example.com")).first())

    def test_invitation_redemption_is_idempotent_for_already_linked_identity(self):
        token, invitation = self._invite()
        first = self._bootstrap(invitation_token=token)
        second = self._bootstrap(invitation_token=None)
        self.assertEqual(first["id"], second["id"])
        self.assertEqual(len(list(self.db.scalars(select(AuthIdentity).where(AuthIdentity.provider == "supabase")))), 1)
        self.assertEqual(len(list(self.db.scalars(select(ClassMembership)))), 1)

    def test_invite_only_without_token_denies_profile_creation(self):
        self.db.add(AppSetting(key="registration_mode", value="invite_only"))
        self.db.commit()
        with self.assertRaises(HTTPException) as error:
            self._bootstrap()
        self.assertEqual(error.exception.status_code, 403)
        self.assertIsNone(self.db.scalars(select(User).where(User.email == "student@example.com")).first())
        self.assertEqual(len(list(self.db.scalars(select(AuthIdentity)))), 0)

    def test_open_registration_creates_unassigned_student(self):
        self.db.add(AppSetting(key="registration_mode", value="open"))
        self.db.commit()
        response = self._bootstrap()
        user = self.db.get(User, response["id"])
        self.assertEqual(user.role, "student")
        self.assertIsNone(user.college_id)
        self.assertIsNone(user.password_hash)
        self.assertEqual(len(list(self.db.scalars(select(ClassMembership).where(ClassMembership.user_id == user.id)))), 0)
        self.assertEqual(len(list(self.db.scalars(select(FacultyAssignment).where(FacultyAssignment.user_id == user.id)))), 0)

    def test_provider_display_name_is_optional_and_capped_to_user_column_contract(self):
        self.db.add(AppSetting(key="registration_mode", value="open"))
        self.db.commit()
        response = self._bootstrap(full_name="A" * 150)
        user = self.db.get(User, response["id"])
        self.assertEqual(user.full_name, "A" * 120)

    def test_missing_provider_display_name_does_not_block_provisioning(self):
        self.db.add(AppSetting(key="registration_mode", value="open"))
        self.db.commit()
        response = self._bootstrap(full_name=None)
        user = self.db.get(User, response["id"])
        self.assertIsNone(user.full_name)

    def test_invalid_or_wrong_email_invitation_never_creates_a_profile(self):
        token, invitation = self._invite(email="someone-else@example.com")
        with self.assertRaises(HTTPException) as error:
            self._bootstrap(invitation_token=token)
        self.assertEqual(error.exception.status_code, 403)
        self.assertIsNone(self.db.scalars(select(User).where(User.email == "student@example.com")).first())
        self.assertIsNone(self.db.get(OnboardingInvitation, invitation.id).used_at)

    def test_used_invitation_cannot_be_redeemed_for_another_identity(self):
        token, invitation = self._invite()
        self._bootstrap(invitation_token=token)
        with self.assertRaises(HTTPException) as error:
            self._bootstrap(subject=str(uuid4()), email="another@example.com", invitation_token=token)
        self.assertEqual(error.exception.status_code, 403)
        self.assertIsNone(self.db.scalars(select(User).where(User.email == "another@example.com")).first())

    def test_expired_invitation_never_creates_a_profile(self):
        token, invitation = self._invite(expires_in_days=0)
        invitation.expires_at = datetime.now(timezone.utc) - timedelta(minutes=2)
        self.db.commit()
        with self.assertRaises(HTTPException) as error:
            self._bootstrap(invitation_token=token)
        self.assertEqual(error.exception.status_code, 403)
        self.assertIsNone(self.db.scalars(select(User).where(User.email == "student@example.com")).first())
        self.assertIsNone(self.db.get(OnboardingInvitation, invitation.id).used_at)

    def test_approval_required_mode_rejects_signup_without_invitation(self):
        self.db.add(AppSetting(key="registration_mode", value="approval_required"))
        self.db.commit()
        with self.assertRaises(HTTPException) as error:
            self._bootstrap()
        self.assertEqual(error.exception.status_code, 403)

    def test_faculty_invitation_creates_explicit_assignment_not_student_membership(self):
        from app.models import Program, Subject
        program = Program(college="Provisioning College", branch="CSE", year=2026, semester=1)
        self.db.add(program)
        self.db.flush()
        subject = Subject(program_id=program.id, code="CS100", name="Computer Science", type="core")
        self.db.add(subject)
        self.db.flush()
        token, invitation = self._invite(role="faculty", subject_id=subject.id)
        response = self._bootstrap(invitation_token=token)
        user = self.db.get(User, response["id"])
        assignment = self.db.scalars(select(FacultyAssignment).where(FacultyAssignment.user_id == user.id)).one()
        self.assertEqual(user.role, "faculty")
        self.assertEqual(assignment.subject_id, subject.id)
        self.assertEqual(assignment.cohort_id, self.cohort.id)
        self.assertEqual(len(list(self.db.scalars(select(ClassMembership).where(ClassMembership.user_id == user.id)))), 0)


if __name__ == "__main__":
    unittest.main()
