"""Security controls exercised with real bearer authentication and isolated data."""
import json
import os
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from uuid import uuid4

from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core import config
from app.core.database import Base, get_db
from app.core.security import create_access_token, hash_password, verify_password
from app.main import app
from app.models import AccountSecurityState, AuditEvent, AuthIdentity, AuthSession, User
from app.services.auth_sessions import (
    provider_details, record_session, register_provider_session, require_session,
    revoke_sessions,
)


class AccountSecurityTests(unittest.TestCase):
    def setUp(self):
        self.environment = patch.dict(os.environ, {"SECRET_KEY": "isolated-security-test-key-with-over-32-characters"})
        self.environment.start()
        self.mode = config.AUTH_MODE
        config.AUTH_MODE = "legacy"
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.password = "original-private-password"
        self.user = User(email="security@example.com", password_hash=hash_password(self.password))
        self.other = User(email="unrelated@example.com", password_hash=None)
        self.db.add_all([self.user, self.other])
        self.db.flush()
        self.current = record_session(self.db, self.user, provider="legacy")
        self.second = record_session(self.db, self.user, provider="legacy")
        self.unrelated = record_session(self.db, self.other, provider="legacy")
        self.db.commit()
        self.token = create_access_token(self.user.id, session_id=self.current.id)
        self.second_token = create_access_token(self.user.id, session_id=self.second.id)
        self.old_overrides = app.dependency_overrides.copy()
        app.dependency_overrides.clear()
        def isolated_db():
            try:
                yield self.db
            except Exception:
                self.db.rollback()
                raise
        app.dependency_overrides[get_db] = isolated_db
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        app.dependency_overrides.clear()
        app.dependency_overrides.update(self.old_overrides)
        self.db.close()
        self.engine.dispose()
        config.AUTH_MODE = self.mode
        self.environment.stop()

    def headers(self, token=None):
        return {"Authorization": f"Bearer {token or self.token}"}

    def overview(self, token=None):
        return self.client.get("/me/security", headers=self.headers(token))

    def test_overview_reports_real_status_without_credentials(self):
        response = self.overview()
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()
        self.assertFalse(data["email_verified"])
        self.assertEqual(data["session_count"], 2)
        self.assertEqual(sum(row["current"] for row in data["sessions"]), 1)
        self.assertNotIn(self.unrelated.id, response.text)
        for secret in (self.token, self.password, self.user.password_hash):
            self.assertNotIn(secret, response.text)
        self.assertEqual(response.headers["cache-control"], "no-store")

    def test_write_quota_is_persistent_per_account_and_does_not_block_revocation(self):
        with patch("app.services.request_limits.MUTATION_HOURLY_LIMIT", 1):
            first = self.client.patch("/me/preferences", json={}, headers=self.headers())
            self.assertEqual(first.status_code, 200, first.text)
            self.db.expire_all()
            second = self.client.patch("/me/preferences", json={}, headers=self.headers(self.second_token))
            self.assertEqual(second.status_code, 429, second.text)
            self.assertGreater(int(second.headers["retry-after"]), 0)
            foreign_token = create_access_token(self.other.id, session_id=self.unrelated.id)
            self.assertEqual(self.client.patch("/me/preferences", json={}, headers=self.headers(foreign_token)).status_code, 200)
            self.assertEqual(self.overview().status_code, 200)
            self.assertEqual(self.client.post("/me/security/sign-out", headers=self.headers()).status_code, 200)
            self.assertEqual(self.overview().status_code, 401)

    def test_study_backup_quota_is_account_scoped_and_credentials_are_excluded(self):
        with patch("app.services.request_limits.BACKUP_HOURLY_LIMIT", 1):
            response = self.client.get("/me/study-backup", headers=self.headers())
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.headers["cache-control"], "no-store")
            for secret in (self.token, self.password, self.user.password_hash):
                self.assertNotIn(secret, response.text)
            self.assertEqual(self.client.get("/me/study-backup", headers=self.headers(self.second_token)).status_code, 429)
            foreign_token = create_access_token(self.other.id, session_id=self.unrelated.id)
            self.assertEqual(self.client.get("/me/study-backup", headers=self.headers(foreign_token)).status_code, 200)

    def test_optional_auth_rejects_present_malformed_headers(self):
        self.assertEqual(self.client.get("/programs").status_code, 200)
        for value in ("Basic invalid", "Bearer", "", "Bearer invalid"):
            response = self.client.get("/programs", headers={"Authorization": value})
            self.assertEqual(response.status_code, 401, response.text)

    def test_search_quota_applies_to_anonymous_and_authenticated_queries(self):
        from app.services.rate_limiter import RateLimitRule
        def low_limit(**kwargs):
            return RateLimitRule(**{**kwargs, "limit": 1})
        with patch("app.routers.search.RateLimitRule", side_effect=low_limit):
            self.assertEqual(self.client.get("/search?q=test").status_code, 200)
            blocked = self.client.get("/search?q=test", headers=self.headers())
            self.assertEqual(blocked.status_code, 429, blocked.text)
            self.assertGreater(int(blocked.headers["retry-after"]), 0)

    def test_main_app_rejected_and_failed_requests_keep_security_headers(self):
        from app.routers import preferences
        headers = {**self.headers(), "Origin": config.CORS_ORIGINS[0]}
        oversized = self.client.patch("/me/preferences", content=b"x" * (1024 * 1024 + 1), headers=headers)
        with patch.object(config, "APP_ENV", "production"), patch.object(preferences, "user_preferences", side_effect=RuntimeError("private-fixture")), self.assertLogs("acadbud.http", level="ERROR"):
            failed = self.client.get("/me/preferences", headers=headers)
        for response, status in ((oversized, 413), (failed, 500)):
            self.assertEqual(response.status_code, status, response.text)
            self.assertEqual(response.headers["cache-control"], "no-store")
            self.assertEqual(response.headers["x-content-type-options"], "nosniff")
            self.assertEqual(response.headers["x-frame-options"], "DENY")
            self.assertEqual(response.headers["access-control-allow-origin"], config.CORS_ORIGINS[0])
            self.assertNotIn("private-fixture", response.text)

    def test_signed_but_untracked_and_expired_sessions_are_rejected(self):
        self.assertEqual(self.overview(create_access_token(self.user.id)).status_code, 401)
        self.current.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        self.db.commit()
        self.assertEqual(self.overview().status_code, 401)

    def test_suspended_account_rejects_existing_bearers_and_password_login(self):
        self.user.deactivated_at = datetime.now(timezone.utc)
        self.db.commit()
        self.assertEqual(self.overview().status_code, 401)
        response = self.client.post("/auth/login", json={"email": self.user.email, "password": self.password})
        self.assertEqual(response.status_code, 401, response.text)

    def test_revocation_is_owned_and_blocks_next_request(self):
        foreign = self.client.delete(f"/me/security/sessions/{self.unrelated.id}", headers=self.headers())
        self.assertEqual(foreign.status_code, 404)
        result = self.client.post("/me/security/sessions/revoke", json={"scope": "others"}, headers=self.headers())
        self.assertEqual(result.status_code, 200, result.text)
        self.assertFalse(result.json()["current_session_revoked"])
        self.assertEqual(self.overview(self.second_token).status_code, 401)
        self.assertEqual(self.overview().status_code, 200)
        self.assertIsNone(self.db.get(AuthSession, self.unrelated.id).revoked_at)

    def test_sign_out_all_includes_current_session(self):
        result = self.client.post("/me/security/sessions/revoke", json={"scope": "all"}, headers=self.headers())
        self.assertEqual(result.status_code, 200, result.text)
        self.assertTrue(result.json()["current_session_revoked"])
        self.assertEqual(self.overview().status_code, 401)
        self.assertEqual(self.overview(self.second_token).status_code, 401)

    def test_sign_out_current_leaves_other_sessions_active(self):
        response = self.client.post("/me/security/sign-out", headers=self.headers())
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.overview().status_code, 401)
        self.assertEqual(self.overview(self.second_token).status_code, 200)

    def test_password_rotation_requires_current_secret_and_replaces_session(self):
        payload = {"current_password": "wrong-password", "new_password": "replacement-private-password"}
        wrong = self.client.post("/me/security/password", json=payload, headers=self.headers())
        self.assertEqual(wrong.status_code, 400, wrong.text)
        self.assertEqual(self.overview().status_code, 200)
        payload["current_password"] = self.password
        changed = self.client.post("/me/security/password", json=payload, headers=self.headers())
        self.assertEqual(changed.status_code, 200, changed.text)
        self.assertEqual(self.overview().status_code, 401)
        self.assertEqual(self.overview(self.second_token).status_code, 401)
        renewed = self.overview(changed.json()["access_token"])
        self.assertEqual(renewed.status_code, 200, renewed.text)
        self.assertEqual(renewed.json()["session_count"], 1)
        self.assertIsNotNone(renewed.json()["password_changed_at"])
        self.db.refresh(self.user)
        self.assertTrue(verify_password(payload["new_password"], self.user.password_hash))
        self.assertFalse(verify_password(self.password, self.user.password_hash))
        logs = json.dumps([event.event_data for event in self.db.scalars(select(AuditEvent))], default=str)
        for secret in (self.password, payload["new_password"], self.token, self.user.password_hash):
            self.assertNotIn(secret, logs)

    def test_invalid_password_payload_does_not_echo_secret(self):
        response = self.client.post("/me/security/password", json={"current_password": self.password, "new_password": "short", "unexpected_secret": "do-not-echo-this"}, headers=self.headers())
        self.assertEqual(response.status_code, 422, response.text)
        for secret in (self.password, "do-not-echo-this", '"input"', '"ctx"'):
            self.assertNotIn(secret, response.text)

    def claims(self, session_id=None, age=100):
        return {"session_id": session_id or str(uuid4()), "iat": int(datetime.now(timezone.utc).timestamp()), "amr": [{"method": "password", "timestamp": int(datetime.now(timezone.utc).timestamp()) - age}]}

    def test_provider_revocation_cannot_be_bypassed_by_refresh_or_bootstrap(self):
        claims = self.claims()
        row = register_provider_session(self.db, self.user, claims)
        self.db.commit()
        revoke_sessions(self.db, self.user, current_id=self.current.id, target_id=row.id)
        self.db.commit()
        with self.assertRaises(HTTPException):
            register_provider_session(self.db, self.user, claims)
        revoke_sessions(self.db, self.user, current_id=self.current.id, scope="others")
        self.db.commit()
        # A fresh JWT iat cannot mask an older authentication time on an
        # otherwise untracked provider session.
        with self.assertRaises(HTTPException):
            register_provider_session(self.db, self.user, self.claims())
        state = self.db.get(AccountSecurityState, self.user.id)
        state.revoked_before_epoch -= 200
        self.db.commit()
        fresh = register_provider_session(self.db, self.user, self.claims(age=1))
        self.db.commit()
        self.assertEqual(require_session(self.db, self.user, provider="supabase", session_id=fresh.provider_session_id).id, fresh.id)

    def test_provider_enrollment_requires_authentication_time_and_uuid(self):
        for claims in ({}, {"session_id": str(uuid4())}, {"session_id": "invalid", "amr": [{"timestamp": 1}]}):
            with self.assertRaises(HTTPException):
                provider_details(claims)

    def test_local_login_issues_a_tracked_session(self):
        response = self.client.post("/auth/login", json={"email": self.user.email, "password": self.password})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.overview(response.json()["access_token"]).status_code, 200)

    def link_provider(self):
        self.db.add(AuthIdentity(
            user_id=self.user.id, provider="supabase", provider_subject=str(uuid4()),
            email_at_link=self.user.email, email_verified_at=datetime.now(timezone.utc),
        ))
        self.db.commit()

    def test_provider_link_blocks_old_password_login_in_legacy_and_hybrid_modes(self):
        self.link_provider()
        count_before = len(list(self.db.scalars(select(AuthSession))))
        for mode in ("legacy", "hybrid"):
            with self.subTest(mode=mode):
                config.AUTH_MODE = mode
                response = self.client.post("/auth/login", json={"email": self.user.email, "password": self.password})
                self.assertEqual(response.status_code, 401, response.text)
                self.assertEqual(response.json()["detail"], "Invalid email or password")
        self.assertEqual(len(list(self.db.scalars(select(AuthSession)))), count_before)

    def test_old_session_cannot_change_local_password_after_provider_linking(self):
        self.link_provider()
        config.AUTH_MODE = "hybrid"
        response = self.overview()
        self.assertEqual(response.status_code, 200, response.text)
        self.assertFalse(response.json()["local_password_available"])
        self.assertTrue(response.json()["email_verified"])
        previous_hash = self.user.password_hash
        response = self.client.post("/me/security/password", headers=self.headers(), json={
            "current_password": self.password, "new_password": "different-private-password",
        })
        self.assertEqual(response.status_code, 409, response.text)
        self.db.refresh(self.user)
        self.assertEqual(self.user.password_hash, previous_hash)

    def test_revoked_linked_account_cannot_get_a_new_session_with_old_password(self):
        self.link_provider()
        config.AUTH_MODE = "hybrid"
        response = self.client.post("/me/security/sessions/revoke", json={"scope": "all"}, headers=self.headers())
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.overview().status_code, 401)
        response = self.client.post("/auth/login", json={"email": self.user.email, "password": self.password})
        self.assertEqual(response.status_code, 401, response.text)
        self.assertIsNone(self.db.get(AuthSession, self.unrelated.id).revoked_at)


if __name__ == "__main__":
    unittest.main()
