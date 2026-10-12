import importlib.util
import sys
import types
import unittest
from unittest.mock import Mock, patch

from fastapi import HTTPException, Request
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

if "bcrypt" not in sys.modules and importlib.util.find_spec("bcrypt") is None:
    sys.modules["bcrypt"] = types.SimpleNamespace()

from app.core.database import Base
from app.models import BlockedEmailDomain, RateLimitBucket, AppSetting
from app.services.rate_limiter import RateLimitRule, enforce_rate_limits
from app.services.email_domain_policy import email_domain_is_blocked, ensure_email_domain_allowed
from app.services.turnstile import verify_turnstile


class SecurityControlTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.request = Request({"type": "http", "method": "POST", "path": "/public", "headers": [], "client": ("192.0.2.10", 4242), "scheme": "http", "server": ("test", 80), "query_string": b""})

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_rate_limit_is_atomic_persistent_and_does_not_store_raw_identifier(self):
        rule = RateLimitRule(scope="ip", limit=1, window_seconds=3600)
        enforce_rate_limits(self.db, self.request, action="test", rules=(rule,))
        with self.assertRaises(HTTPException) as error:
            enforce_rate_limits(self.db, self.request, action="test", rules=(rule,))
        self.assertEqual(error.exception.status_code, 429)
        bucket = self.db.scalars(select(RateLimitBucket)).one()
        self.assertNotIn("192.0.2.10", bucket.bucket_key)
        self.assertEqual(bucket.attempt_count, 2)

    def test_email_domain_blocklist_is_exact_domain_not_tld(self):
        self.db.add(BlockedEmailDomain(domain="disposable.test", reason="test", is_active=True))
        self.db.commit()
        self.assertTrue(email_domain_is_blocked("person@mail.disposable.test", {"disposable.test"}))
        self.assertFalse(email_domain_is_blocked("person@gmail.com", {"disposable.test"}))
        with self.assertRaises(HTTPException):
            ensure_email_domain_allowed(self.db, "person@disposable.test")

    def test_turnstile_is_optional_only_when_configured_optional(self):
        with patch("app.services.turnstile.config.TURNSTILE_REQUIRED", False), patch("app.services.turnstile.config.TURNSTILE_SECRET_KEY", ""):
            verify_turnstile(None, self.request, expected_action="beta_access_request")

    def test_turnstile_fails_closed_if_required_but_unconfigured(self):
        with patch("app.services.turnstile.config.TURNSTILE_REQUIRED", True), patch("app.services.turnstile.config.TURNSTILE_EXPECTED_HOSTNAMES", {"acadbud.example"}), patch("app.services.turnstile.config.TURNSTILE_SECRET_KEY", ""):
            with self.assertRaises(HTTPException) as error:
                verify_turnstile("fake-token", self.request, expected_action="beta_access_request")
            self.assertEqual(error.exception.status_code, 503)

    def test_turnstile_requires_success_action_and_expected_hostname(self):
        response = Mock()
        response.raise_for_status.return_value = None
        response.json.return_value = {"success": True, "action": "other-action", "hostname": "acadbud.example"}
        with patch("app.services.turnstile.config.TURNSTILE_REQUIRED", True), patch("app.services.turnstile.config.TURNSTILE_EXPECTED_HOSTNAMES", {"acadbud.example"}), patch("app.services.turnstile.config.TURNSTILE_SECRET_KEY", "secret"), patch("app.services.turnstile.httpx.post", return_value=response):
            with self.assertRaises(HTTPException) as error:
                verify_turnstile("token", self.request, expected_action="beta_access_request")
            self.assertEqual(error.exception.status_code, 403)


if __name__ == "__main__":
    unittest.main()
