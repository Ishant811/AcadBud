import unittest

from app.core.production import validate_database_tls, validate_production_origins, validate_provider_url


class ProductionConfigTests(unittest.TestCase):
    def test_provider_endpoints_require_https_and_do_not_echo_configuration(self):
        validate_provider_url("https://project.supabase.co", "SUPABASE_URL", origin_only=True)
        validate_provider_url("https://auth.example.com/auth/v1/.well-known/jwks.json", "SUPABASE_AUTH_JWKS_URL")
        for value in ["http://example.com", "https://secret@example.com", "https://localhost", "https://127.0.0.1", "https://[::1]", "https://example.com?secret=value", "https://example.com#secret", "https://example.com:bad", "https://exam ple.com", "https://example.com\\@localhost"]:
            with self.subTest(value=value), self.assertRaises(RuntimeError) as error:
                validate_provider_url(value, "SUPABASE_URL")
            self.assertNotIn(value, str(error.exception))
        with self.assertRaises(RuntimeError):
            validate_provider_url("https://example.com/path", "SUPABASE_URL", origin_only=True)

    def test_exact_public_https_origins(self):
        validate_production_origins(["https://acadbud.in", "https://preview.example.com:8443"])

    def test_rejects_insecure_or_malformed_origins_without_echoing_values(self):
        for origin in ["*", "https://*.example.com", "http://example.com", "https://example.com/", "https://example.com/path", "https://example.com?x=1", "https://example.com#x", "https://secret@example.com", "https://localhost", "https://127.0.0.1", "https://[::1]", "https://example.com:bad", "https://exam ple.com"]:
            with self.subTest(origin=origin), self.assertRaises(RuntimeError) as caught:
                validate_production_origins([origin])
            self.assertNotIn(origin, str(caught.exception))
        with self.assertRaises(RuntimeError):
            validate_production_origins([])

    def test_requires_explicit_database_transport_security(self):
        for mode in ["require", "verify-ca", "verify-full"]:
            validate_database_tls(f"postgresql+psycopg://user:private@db.example/db?sslmode={mode}")
        for query in ["", "?sslmode=disable", "?sslmode=prefer", "?sslmode=require&sslmode=disable"]:
            with self.assertRaises(RuntimeError) as caught:
                validate_database_tls("postgresql+psycopg://user:private@db.example/db" + query)
            self.assertNotIn("private", str(caught.exception))
