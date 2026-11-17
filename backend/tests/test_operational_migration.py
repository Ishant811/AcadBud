"""The operational migration preserves prior rows and round-trips on a disposable DB."""
from contextlib import closing
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest


class OperationalMigrationTests(unittest.TestCase):
    def test_upgrade_and_downgrade_preserve_users_and_pdf_jobs(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "operations.db"
            environment = {**os.environ, "DATABASE_URL": f"sqlite:///{path}", "APP_ENV": "test", "PYTHON_DOTENV_DISABLED": "1"}
            def migrate(*arguments):
                subprocess.run([sys.executable, "-m", "alembic", *arguments], cwd=Path(__file__).resolve().parents[1],
                    env=environment, check=True, capture_output=True)
            migrate("upgrade", "c95d6e1f402a")
            with closing(sqlite3.connect(path)) as connection, connection:
                connection.execute("INSERT INTO users (id,email,password_hash,role) VALUES (1,'migration@example.test','retained','student')")
                connection.execute("INSERT INTO pdf_import_jobs (id,user_id,original_filename,storage_path,status) VALUES (1,1,'retained.pdf','private/retained.pdf','processing')")
            for revision in ("head", "c95d6e1f402a", "head"):
                migrate("downgrade" if revision == "c95d6e1f402a" else "upgrade", revision)
                with closing(sqlite3.connect(path)) as connection:
                    self.assertEqual(connection.execute("SELECT email,password_hash FROM users WHERE id=1").fetchone(), ("migration@example.test", "retained"))
                    self.assertEqual(connection.execute("SELECT original_filename,storage_path,status FROM pdf_import_jobs WHERE id=1").fetchone(), ("retained.pdf", "private/retained.pdf", "processing"))
                    if revision == "head":
                        self.assertEqual(connection.execute("SELECT processing_started_at,processing_token FROM pdf_import_jobs").fetchone(), (None, None))
                        self.assertEqual(connection.execute("SELECT deactivated_at FROM users").fetchone(), (None,))


if __name__ == "__main__":
    unittest.main()
