import hashlib
import importlib.util
import sys
import types
import unittest

try:
    _bcrypt_spec = importlib.util.find_spec("bcrypt")
except ValueError:
    _bcrypt_spec = None
if _bcrypt_spec is None or not hasattr(sys.modules.get("bcrypt"), "hashpw"):
    def _gensalt():
        return b"test-salt"
    def _hashpw(password, salt):
        return b"test$" + hashlib.sha256(salt + password).hexdigest().encode()
    def _checkpw(password, stored):
        if len(password) > 72:
            raise ValueError("password too long")
        return _hashpw(password, b"test-salt") == stored
    sys.modules["bcrypt"] = types.SimpleNamespace(gensalt=_gensalt, hashpw=_hashpw, checkpw=_checkpw)

from app.core import security
security.bcrypt = sys.modules["bcrypt"]


class PasswordHashTests(unittest.TestCase):
    def test_new_hash_handles_passwords_over_bcrypt_byte_limit(self):
        password = "🔐" * 40  # 160 UTF-8 bytes
        stored = security.hash_password(password)
        self.assertTrue(stored.startswith("sha256bcrypt$"))
        self.assertTrue(security.verify_password(password, stored))
        self.assertFalse(security.verify_password(password + "x", stored))

    def test_legacy_bcrypt_hashes_remain_verifiable(self):
        legacy = security.bcrypt.hashpw(b"old-password", security.bcrypt.gensalt()).decode()
        self.assertTrue(security.verify_password("old-password", legacy))
        self.assertFalse(security.verify_password("wrong-password", legacy))

    def test_over_limit_legacy_password_fails_closed(self):
        legacy = security.bcrypt.hashpw(b"legacy", security.bcrypt.gensalt()).decode()
        self.assertFalse(security.verify_password("x" * 100, legacy))

    def test_provider_managed_account_without_local_hash_fails_password_check(self):
        self.assertFalse(security.verify_password("any-password", None))


if __name__ == "__main__":
    unittest.main()
