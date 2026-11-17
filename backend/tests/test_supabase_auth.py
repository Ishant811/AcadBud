"""Supabase token-verification tests without network access or project secrets."""
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import uuid4

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

from app.core import config
from app.core.supabase_auth import SupabaseAuthError, decode_supabase_access_token, has_supabase_issuer, get_verified_supabase_user


class _FakeJwksClient:
    def __init__(self, key):
        self.key = key

    def get_signing_key_from_jwt(self, token):
        return SimpleNamespace(key=self.key)


class SupabaseJWTVerificationTests(unittest.TestCase):
    def setUp(self):
        self.issuer = "https://project-ref.example.supabase.co/auth/v1"
        self.old = {
            "SUPABASE_URL": config.SUPABASE_URL,
            "SUPABASE_PUBLISHABLE_KEY": config.SUPABASE_PUBLISHABLE_KEY,
            "SUPABASE_AUTH_ISSUER": config.SUPABASE_AUTH_ISSUER,
            "SUPABASE_AUTH_JWKS_URL": config.SUPABASE_AUTH_JWKS_URL,
            "SUPABASE_JWT_AUDIENCE": config.SUPABASE_JWT_AUDIENCE,
            "SUPABASE_JWT_SECRET": config.SUPABASE_JWT_SECRET,
            "SUPABASE_ANON_KEY": config.SUPABASE_ANON_KEY,
        }
        config.SUPABASE_URL = "https://project-ref.example.supabase.co"
        config.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_only"
        config.SUPABASE_ANON_KEY = "sb_publishable_test_only"
        config.SUPABASE_AUTH_ISSUER = self.issuer
        config.SUPABASE_AUTH_JWKS_URL = f"{self.issuer}/.well-known/jwks.json"
        config.SUPABASE_JWT_AUDIENCE = "authenticated"
        config.SUPABASE_JWT_SECRET = ""
        self.private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        self.user_id = str(uuid4())

    def tearDown(self):
        for name, value in self.old.items():
            setattr(config, name, value)

    def _token(self, *, issuer=None, audience="authenticated", role="authenticated", anonymous=False, expired=False, key=None):
        now = datetime.now(timezone.utc)
        payload = {
            "iss": issuer or self.issuer,
            "aud": audience,
            "exp": int((now - timedelta(minutes=1) if expired else now + timedelta(minutes=5)).timestamp()),
            "iat": int(now.timestamp()),
            "sub": self.user_id,
            "role": role,
            "email": "student@example.com",
            "is_anonymous": anonymous,
        }
        return jwt.encode(payload, key or self.private_key, algorithm="RS256", headers={"kid": "test-key"})

    def test_valid_asymmetric_jwt_is_verified_and_claims_returned(self):
        token = self._token()
        with patch("app.core.supabase_auth._jwks_client", return_value=_FakeJwksClient(self.private_key.public_key())):
            claims = decode_supabase_access_token(token)
        self.assertEqual(claims["sub"], self.user_id)
        self.assertEqual(claims["email"], "student@example.com")

    def test_unverified_claim_parser_is_only_used_for_dispatch(self):
        token = self._token()
        self.assertTrue(has_supabase_issuer(token))
        self.assertFalse(has_supabase_issuer("not-a-jwt"))

    def test_wrong_issuer_is_rejected_before_jwks_fetch(self):
        token = self._token(issuer="https://attacker.invalid/auth/v1")
        with patch("app.core.supabase_auth._jwks_client") as client:
            with self.assertRaises(SupabaseAuthError):
                decode_supabase_access_token(token)
            client.assert_not_called()

    def test_wrong_audience_is_rejected(self):
        token = self._token(audience="anon")
        with patch("app.core.supabase_auth._jwks_client", return_value=_FakeJwksClient(self.private_key.public_key())):
            with self.assertRaises(SupabaseAuthError):
                decode_supabase_access_token(token)

    def test_expired_token_is_rejected(self):
        token = self._token(expired=True)
        with patch("app.core.supabase_auth._jwks_client", return_value=_FakeJwksClient(self.private_key.public_key())):
            with self.assertRaises(SupabaseAuthError):
                decode_supabase_access_token(token)

    def test_service_role_and_anonymous_tokens_are_rejected(self):
        for overrides in ({"role": "service_role"}, {"anonymous": True}):
            token = self._token(**overrides)
            with patch("app.core.supabase_auth._jwks_client", return_value=_FakeJwksClient(self.private_key.public_key())):
                with self.assertRaises(SupabaseAuthError):
                    decode_supabase_access_token(token)

    def test_invalid_signature_is_rejected(self):
        token = self._token()
        wrong_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        with patch("app.core.supabase_auth._jwks_client", return_value=_FakeJwksClient(wrong_key.public_key())):
            with self.assertRaises(SupabaseAuthError):
                decode_supabase_access_token(token)

    def _verified_profile(self, profile):
        response = Mock()
        response.json.return_value = profile
        with patch("app.core.supabase_auth.decode_supabase_access_token", return_value={"sub": self.user_id, "email": "student@example.com"}), patch("app.core.supabase_auth.httpx.get", return_value=response):
            return get_verified_supabase_user("fixture-profile-token")

    def test_phone_confirmation_or_user_metadata_cannot_verify_email(self):
        for confirmation in [None, "", True]:
            with self.subTest(confirmation=confirmation), self.assertRaises(SupabaseAuthError):
                self._verified_profile({"id": self.user_id, "email": "student@example.com", "email_confirmed_at": confirmation,
                    "confirmed_at": "2026-10-12T10:00:00Z", "phone_confirmed_at": "2026-10-12T10:00:00Z",
                    "user_metadata": {"email_verified": True, "email_confirmed_at": "2026-10-12T10:00:00Z"}})

    def test_verified_profile_email_must_match_signed_session_email(self):
        with self.assertRaises(SupabaseAuthError):
            self._verified_profile({"id": self.user_id, "email": "different@example.com", "email_confirmed_at": "2026-10-12T10:00:00Z"})

    def test_explicit_email_confirmation_accepts_normalized_matching_email(self):
        profile = {"id": self.user_id, "email": "Student@Example.com", "email_confirmed_at": "2026-10-12T10:00:00Z"}
        self.assertEqual(self._verified_profile(profile), profile)


if __name__ == "__main__":
    unittest.main()
