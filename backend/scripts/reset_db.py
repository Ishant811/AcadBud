"""Destructive, local-only reset utility retained for deliberate test resets.

This erases every user, progress tick and personal deadline. It is NOT a schema
migration tool. Use Alembic for schema changes. The long confirmation flag is
intentional protection against accidental data loss.
"""
import os
import subprocess
import sys
from pathlib import Path

from app.core.database import engine
from scripts.bootstrap import bootstrap


def reset_db(confirmed: bool) -> int:
    url = engine.url
    if url.get_backend_name() != "sqlite" or not url.database or url.database == ":memory:":
        print("reset_db only works with a SQLite database file.")
        return 1
    if not confirmed:
        print(f"DANGER: this deletes {url.database}, including all users and progress.")
        print("This is not a migration tool. Use Alembic for schema changes.")
        print("If you intentionally want to erase this local database, run:")
        print("  python -m scripts.reset_db --i-understand-this-erases-all-data")
        return 1
    engine.dispose()
    path = Path(url.database)
    if path.exists():
        path.unlink()
        print(f"Deleted {path}")
    environment = os.environ.copy()
    environment["DATABASE_URL"] = str(url)
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=Path(__file__).resolve().parents[1],
        env=environment,
        check=True,
    )
    bootstrap()
    return 0


if __name__ == "__main__":
    sys.exit(reset_db("--i-understand-this-erases-all-data" in sys.argv))
