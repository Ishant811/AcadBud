"""Tests for staged legacy/Supabase bearer-token resolution."""
import unittest
from datetime import datetime, timezone
from unittest.mock import patch
from uuid import uuid4

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core import config
from app.core.database import Base
from app.core.deps import get_current_user
from app.models import AuthIdentity, User
from app.services.auth_sessions import record_session


class CurrentUserDependencyTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.user = User(email="mapped@example.com", password_hash="legacy-hash")
        self.db.add(self.user)
        self.db.flush()
        self.subject = str(uuid4())
        self.db.add(AuthIdentity(
            user_id=self.user.id,
            provider="supabase",
            provider_subject=self.subject,
            email_at_link="mapped@example.com",
            email_verified_at=datetime.now(timezone.utc),
        ))
        self.legacy_session = record_session(self.db, self.user, provider="legacy")
        self.provider_id = str(uuid4())
        record_session(self.db, self.user, provider="supabase", provider_session_id=self.provider_id)
        self.db.commit()
        self.old_mode = config.AUTH_MODE

    def tearDown(self):
        config.AUTH_MODE = self.old_mode
        self.db.close()
        self.engine.dispose()

    def _creds(self, token):
        return HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)

    def test_legacy_mode_keeps_existing_app_token_path(self):
        config.AUTH_MODE = "legacy"
        with patch("app.core.deps.decode_access_token", return_value=self.user.id), patch("app.core.deps.decode_access_token_claims", return_value={"sid": self.legacy_session.id}):
            user = get_current_user(self._creds("legacy-token"), self.db)
        self.assertEqual(user.id, self.user.id)

    def test_hybrid_mode_maps_verified_supabase_subject_to_internal_id(self):
        config.AUTH_MODE = "hybrid"
        claims = {"sub": self.subject, "email": "mapped@example.com", "session_id": self.provider_id}
        with patch("app.core.deps.decode_access_token", return_value=None), \
             patch("app.core.deps.has_supabase_issuer", return_value=True), \
             patch("app.core.deps.decode_supabase_access_token", return_value=claims):
            user = get_current_user(self._creds("supabase-token"), self.db)
        self.assertEqual(user.id, self.user.id)

    def test_supabase_mode_rejects_legacy_token(self):
        config.AUTH_MODE = "supabase"
        with patch("app.core.deps.has_supabase_issuer", return_value=False):
            with self.assertRaises(HTTPException) as error:
                get_current_user(self._creds("legacy-token"), self.db)
        self.assertEqual(error.exception.status_code, 401)

    def test_mapped_subject_with_email_mismatch_fails_closed(self):
        config.AUTH_MODE = "hybrid"
        claims = {"sub": self.subject, "email": "changed@example.com"}
        with patch("app.core.deps.decode_access_token", return_value=None), \
             patch("app.core.deps.has_supabase_issuer", return_value=True), \
             patch("app.core.deps.decode_supabase_access_token", return_value=claims):
            with self.assertRaises(HTTPException) as error:
                get_current_user(self._creds("supabase-token"), self.db)
        self.assertEqual(error.exception.status_code, 401)

    def test_unmapped_supabase_subject_fails_closed(self):
        config.AUTH_MODE = "hybrid"
        claims = {"sub": str(uuid4()), "email": "mapped@example.com", "session_id": self.provider_id}
        with patch("app.core.deps.decode_access_token", return_value=None), \
             patch("app.core.deps.has_supabase_issuer", return_value=True), \
             patch("app.core.deps.decode_supabase_access_token", return_value=claims):
            with self.assertRaises(HTTPException) as error:
                get_current_user(self._creds("supabase-token"), self.db)
        self.assertEqual(error.exception.status_code, 401)


if __name__ == "__main__":
    unittest.main()
