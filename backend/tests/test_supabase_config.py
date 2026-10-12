import os
import subprocess
import sys
import unittest
from pathlib import Path

from app.core.config import normalize_database_url

BACKEND_DIR = Path(__file__).resolve().parents[1]


class DatabaseURLNormalizationTests(unittest.TestCase):
    def test_postgres_scheme_selects_psycopg3(self):
        self.assertEqual(
            normalize_database_url("postgres://user:pass@host:6543/db"),
            "postgresql+psycopg://user:pass@host:6543/db",
        )

    def test_pooler_flag_is_removed_but_sslmode_is_preserved(self):
        self.assertEqual(
            normalize_database_url(
                "postgresql://user:pass@host:6543/db?pgbouncer=true&sslmode=require"
            ),
            "postgresql+psycopg://user:pass@host:6543/db?sslmode=require",
        )

    def test_sqlite_url_is_unchanged(self):
        self.assertEqual(
            normalize_database_url("sqlite:///./acadbud.db"),
            "sqlite:///./acadbud.db",
        )

    def test_auth_can_use_supabase_url_without_enabling_remote_storage(self):
        environment = os.environ.copy()
        environment.update({
            "APP_ENV": "development",
            "AUTH_MODE": "hybrid",
            "SUPABASE_URL": "https://project-ref.example.supabase.co",
            "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_test_value",
        })
        environment.pop("SUPABASE_SERVICE_ROLE_KEY", None)
        result = subprocess.run(
            [sys.executable, "-c", "from app.core import config; assert config.SUPABASE_AUTH_CONFIGURED; assert not config.SUPABASE_STORAGE_CONFIGURED"],
            cwd=BACKEND_DIR,
            env=environment,
            capture_output=True,
            text=True,
        )
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main()
