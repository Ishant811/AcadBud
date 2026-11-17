import base64
import json
import unittest

from scripts.audit_secret_exposure import findings


class SecretExposureScanTests(unittest.TestCase):
    def test_blank_settings_do_not_consume_next_line_and_sqlite_is_safe(self):
        self.assertEqual(findings(b"GEMINI_API_KEY=\n# a long explanatory comment\nDATABASE_URL=sqlite:///./acadbud.db", ".env.example"), [])

    def test_ignored_environment_files_are_reported_without_values(self):
        value = b"a-real-sensitive-value-123456789"
        result = findings(b"GEMINI_API_KEY=" + value, "backend/.env")
        self.assertEqual(result, ["environment-secret-setting"])
        self.assertNotIn(value.decode(), str(result))

    def test_browser_anon_jwt_is_distinguished_from_service_role(self):
        for role, expected in [("anon", []), ("service_role", ["supabase-service-role-jwt"])]:
            payload = base64.urlsafe_b64encode(json.dumps({"role": role}).encode()).rstrip(b"=")
            self.assertEqual(findings(b"eyJhbGciOiJIUzI1NiJ9." + payload + b".signature", "bundle.js"), expected)
