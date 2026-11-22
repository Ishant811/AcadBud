"""Invitation bearer privacy and failure isolation; all provider calls are mocked."""
import contextlib
from datetime import datetime, timedelta, timezone
import hashlib
from html.parser import HTMLParser
import io
import os
from pathlib import Path
import subprocess
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

import httpx

from app.core import config
from app.services.invitation_email import deliver_invitation_email


class InvitationEmailTests(unittest.TestCase):
    def setUp(self):
        self.settings = patch.multiple(config, INVITATION_EMAIL_ENABLED=True,
            BREVO_API_KEY="fixture-api-key-never-for-production", EMAIL_FROM_ADDRESS="noreply@notify.example.com",
            EMAIL_FROM_NAME="AcadBud", EMAIL_SITE_URL="https://acadbud.example.com")
        self.settings.start()
        self.transport = patch("app.services.invitation_email.httpx.post")
        self.post = self.transport.start()
        self.post.return_value = Mock(status_code=201)
        self.post.return_value.json.return_value = {"messageId": "fixture-message-id"}
        self.token = "fixture-private-invitation-token-12345678901234567890"
        self.invitation = SimpleNamespace(id=41, email="student@example.com", used_at=None,
            revoked_at=None, expires_at=datetime.now(timezone.utc) + timedelta(days=1),
            token_hash=hashlib.sha256(self.token.encode()).hexdigest())

    def tearDown(self):
        self.transport.stop()
        self.settings.stop()

    def test_disabled_delivery_never_calls_provider(self):
        with patch.object(config, "INVITATION_EMAIL_ENABLED", False):
            result = deliver_invitation_email(self.invitation, self.token)
        self.assertEqual(result.status, "disabled")
        self.post.assert_not_called()

    def test_accepted_delivery_has_one_recipient_and_no_token_bearing_link(self):
        result = deliver_invitation_email(self.invitation, self.token)
        self.assertEqual(result.status, "accepted")
        self.post.assert_called_once()
        args, kwargs = self.post.call_args
        self.assertEqual(args, ("https://api.brevo.com/v3/smtp/email",))
        self.assertEqual(kwargs["json"]["to"], [{"email": self.invitation.email}])
        self.assertEqual(kwargs["timeout"], 5.0)
        self.assertFalse(kwargs["follow_redirects"])
        self.assertEqual(kwargs["headers"]["api-key"], config.BREVO_API_KEY)
        self.assertIn(self.token, kwargs["json"]["textContent"])
        links = []
        class Links(HTMLParser):
            def handle_starttag(self, tag, attrs):
                if tag == "a": links.append(dict(attrs)["href"])
        Links().feed(kwargs["json"]["htmlContent"])
        self.assertEqual(links, [config.EMAIL_SITE_URL])
        self.assertNotIn(self.token, str(result))

    def test_revoked_used_expired_and_mismatched_tokens_are_not_sent(self):
        for field, value in [("used_at", datetime.now(timezone.utc)),
                             ("revoked_at", datetime.now(timezone.utc)),
                             ("expires_at", datetime.now(timezone.utc) - timedelta(seconds=1)),
                             ("token_hash", "0" * 64)]:
            original = getattr(self.invitation, field)
            setattr(self.invitation, field, value)
            self.assertEqual(deliver_invitation_email(self.invitation, self.token).status, "skipped")
            setattr(self.invitation, field, original)
        self.post.assert_not_called()

    def test_timeout_or_provider_failure_does_not_retry_or_expose_private_details(self):
        private = config.BREVO_API_KEY + self.token
        for kind in ("timeout", "provider_error", "bad_response"):
            self.post.reset_mock(side_effect=True)
            self.post.side_effect = None
            if kind == "timeout":
                self.post.side_effect = httpx.ReadTimeout(private)
            else:
                self.post.return_value = Mock(status_code=503 if kind == "provider_error" else 201, text=private)
                self.post.return_value.json.side_effect = ValueError(private)
            output = io.StringIO()
            with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
                result = deliver_invitation_email(self.invitation, self.token)
            self.assertEqual(result.status, "unconfirmed")
            self.assertEqual(self.post.call_count, 1)
            self.assertEqual(output.getvalue(), "")
            self.assertNotIn(self.token, str(result))
            self.assertNotIn(config.BREVO_API_KEY, str(result))

    def test_upgrade_message_requires_previous_password_and_preserves_access(self):
        token = "upgrade_" + self.token
        self.invitation.token_hash = hashlib.sha256(token.encode()).hexdigest()
        self.assertEqual(deliver_invitation_email(self.invitation, token).status, "accepted")
        payload = self.post.call_args.kwargs["json"]
        self.assertEqual(payload["subject"], "Upgrade your AcadBud sign-in")
        self.assertIn("previous AcadBud password", payload["textContent"])
        self.assertIn("class access stay unchanged", payload["textContent"])

    def test_idempotency_key_is_stable_for_one_issuance_and_changes_when_token_rotates(self):
        deliver_invitation_email(self.invitation, self.token)
        first = self.post.call_args.kwargs["json"]["headers"]["idempotencyKey"]
        deliver_invitation_email(self.invitation, self.token)
        self.assertEqual(self.post.call_args.kwargs["json"]["headers"]["idempotencyKey"], first)
        self.token += "new"
        self.invitation.token_hash = hashlib.sha256(self.token.encode()).hexdigest()
        deliver_invitation_email(self.invitation, self.token)
        self.assertNotEqual(self.post.call_args.kwargs["json"]["headers"]["idempotencyKey"], first)

    def test_html_content_escapes_values_and_does_not_modify_invitation(self):
        self.token += '<unsafe & "text">'
        self.invitation.token_hash = hashlib.sha256(self.token.encode()).hexdigest()
        self.invitation.email = "a&b@example.com"
        before = vars(self.invitation).copy()
        deliver_invitation_email(self.invitation, self.token)
        html = self.post.call_args.kwargs["json"]["htmlContent"]
        self.assertNotIn("<unsafe", html)
        self.assertIn("&lt;unsafe", html)
        self.assertIn("a&amp;b@example.com", html)
        self.assertEqual(vars(self.invitation), before)


class InvitationEmailConfigurationTests(unittest.TestCase):
    def test_enabled_delivery_rejects_missing_key_invalid_sender_and_unsafe_site(self):
        for overrides in ({"BREVO_API_KEY": ""}, {"EMAIL_FROM_ADDRESS": "invalid-sender"},
                          {"EMAIL_FROM_NAME": ""}, {"EMAIL_SITE_URL": "http://localhost:8000"},
                          {"EMAIL_SITE_URL": "https://example.com/path"}):
            environment = os.environ.copy()
            environment.update({"APP_ENV": "test", "DATABASE_URL": "sqlite://", "AUTH_MODE": "legacy",
                "PYTHON_DOTENV_DISABLED": "1", "PARSER_SANDBOX_MODE": "process",
                "SUPABASE_URL": "", "SUPABASE_SERVICE_ROLE_KEY": "",
                "INVITATION_EMAIL_ENABLED": "true", "BREVO_API_KEY": "fixture-private-key",
                "EMAIL_FROM_ADDRESS": "noreply@example.com", "EMAIL_FROM_NAME": "AcadBud",
                "EMAIL_SITE_URL": "https://example.com", **overrides})
            with self.subTest(overrides=overrides):
                result = subprocess.run([sys.executable, "-c", "from app.core import config"],
                    cwd=Path(__file__).resolve().parents[1], env=environment, capture_output=True, text=True, timeout=15)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("RuntimeError", result.stderr)
                self.assertNotIn("fixture-private-key", result.stderr)


if __name__ == "__main__":
    unittest.main()
