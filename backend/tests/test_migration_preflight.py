import hashlib
import tempfile
import unittest
from pathlib import Path

from scripts.migrate_sqlite_to_postgres import migrate


class MigrationPreflightSafetyTests(unittest.TestCase):
    def test_refuses_sqlite_target_even_in_dry_run_and_leaves_source_unchanged(self):
        # The test only needs an existing source path: migrate rejects a SQLite
        # target before opening or reading the source database. Do not depend on
        # a developer's private acadbud.db being included in the source archive.
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "source.db"
            source.write_bytes(b"fixture source remains untouched")
            before = hashlib.sha256(source.read_bytes()).hexdigest()
            target = Path(directory) / "should-not-be-created.db"
            with self.assertRaisesRegex(ValueError, "must be PostgreSQL"):
                migrate(source, f"sqlite:///{target}", dry_run=True)
            self.assertFalse(target.exists())
            self.assertEqual(hashlib.sha256(source.read_bytes()).hexdigest(), before)

    def test_missing_source_fails_before_any_target_connection(self):
        missing = Path(tempfile.gettempdir()) / "acadbud-source-that-does-not-exist.db"
        with self.assertRaisesRegex(FileNotFoundError, "SQLite source database not found"):
            migrate(missing, "postgresql+psycopg://example:example@127.0.0.1/example", dry_run=True)


if __name__ == "__main__":
    unittest.main()
