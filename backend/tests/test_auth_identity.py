"""Tests for provider identity mapping and safe legacy account linking."""
import unittest
from datetime import datetime, timezone

from sqlalchemy import create_engine, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models import AuthIdentity, User
from app.services.auth_identity import IdentityLinkError, link_supabase_identity_to_existing_user


class AuthIdentityLinkingTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.user = User(email="legacy@example.com", password_hash="existing-hash")
        self.db.add(self.user)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_verified_identity_links_existing_user_after_old_password_check(self):
        from unittest.mock import patch
        with patch("app.services.auth_identity.verify_password", return_value=True):
            linked = link_supabase_identity_to_existing_user(
                self.db,
                subject="1b2c3d4e-5f60-4a70-8b90-123456789abc",
                verified_email="LEGACY@example.com",
                legacy_password="old-password",
            )
        self.db.commit()
        self.assertEqual(linked.id, self.user.id)
        identity = self.db.scalars(select(AuthIdentity)).one()
        self.assertEqual(identity.user_id, self.user.id)
        self.assertEqual(identity.provider, "supabase")
        self.assertEqual(identity.email_at_link, "legacy@example.com")
        self.assertIsNotNone(identity.email_verified_at)

    def test_existing_link_is_idempotent_and_does_not_require_password_again(self):
        from unittest.mock import patch
        subject = "1b2c3d4e-5f60-4a70-8b90-123456789abc"
        with patch("app.services.auth_identity.verify_password", return_value=True):
            first = link_supabase_identity_to_existing_user(
                self.db, subject=subject, verified_email="legacy@example.com", legacy_password="old"
            )
        self.db.commit()
        second = link_supabase_identity_to_existing_user(
            self.db, subject=subject, verified_email="legacy@example.com", legacy_password=None
        )
        self.assertEqual(first.id, second.id)
        self.assertEqual(len(list(self.db.scalars(select(AuthIdentity)))), 1)

    def test_verified_email_alone_cannot_claim_legacy_account(self):
        with self.assertRaisesRegex(IdentityLinkError, "Enter the password previously used"):
            link_supabase_identity_to_existing_user(
                self.db,
                subject="1b2c3d4e-5f60-4a70-8b90-123456789abc",
                verified_email="legacy@example.com",
                legacy_password=None,
            )
        self.assertEqual(len(list(self.db.scalars(select(AuthIdentity)))), 0)

    def test_account_without_legacy_password_requires_admin_review(self):
        self.user.password_hash = None
        self.db.commit()
        with self.assertRaisesRegex(IdentityLinkError, "administrator review"):
            link_supabase_identity_to_existing_user(
                self.db,
                subject="1b2c3d4e-5f60-4a70-8b90-123456789abc",
                verified_email="legacy@example.com",
                legacy_password="anything",
            )

    def test_one_internal_user_cannot_map_to_two_supabase_subjects(self):
        from unittest.mock import patch
        with patch("app.services.auth_identity.verify_password", return_value=True):
            link_supabase_identity_to_existing_user(
                self.db,
                subject="1b2c3d4e-5f60-4a70-8b90-123456789abc",
                verified_email="legacy@example.com",
                legacy_password="old",
            )
        self.db.commit()
        with self.assertRaisesRegex(IdentityLinkError, "already linked to a different"):
            link_supabase_identity_to_existing_user(
                self.db,
                subject="2c3d4e5f-6071-4b81-9c01-23456789abcd",
                verified_email="legacy@example.com",
                legacy_password="old",
            )

    def test_database_constraints_prevent_mapping_same_provider_subject_twice(self):
        identity = AuthIdentity(
            user_id=self.user.id,
            provider="supabase",
            provider_subject="1b2c3d4e-5f60-4a70-8b90-123456789abc",
            email_at_link="legacy@example.com",
            email_verified_at=datetime.now(timezone.utc),
        )
        self.db.add(identity)
        self.db.commit()
        other = User(email="other@example.com", password_hash="hash")
        self.db.add(other)
        self.db.flush()
        self.db.add(AuthIdentity(
            user_id=other.id,
            provider="supabase",
            provider_subject=identity.provider_subject,
            email_at_link="legacy@example.com",
            email_verified_at=datetime.now(timezone.utc),
        ))
        with self.assertRaises(IntegrityError):
            self.db.commit()
        self.db.rollback()

    def test_provider_managed_user_can_have_no_local_password_hash(self):
        user = User(email="provider-only@example.com", password_hash=None)
        self.db.add(user)
        self.db.commit()
        self.assertIsNone(user.password_hash)


if __name__ == "__main__":
    unittest.main()
