"""Safely rehearse AcadBud's SQLite -> disposable Supabase PostgreSQL migration.

Run from any directory with Python dependencies installed:
  python deploy/rehearse_disposable_supabase.py

The PostgreSQL URL is requested with hidden input and never printed. This script
refuses a target with existing public tables, applies Alembic migrations, runs a
read-only migration preflight, and requires an explicit MIGRATE confirmation
before copying any application data.
"""
from __future__ import annotations

import getpass
import hashlib
import os
import subprocess
import sys
from pathlib import Path

from sqlalchemy import create_engine, inspect
from sqlalchemy.engine import make_url

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
SOURCE_DB = BACKEND / "acadbud.db"


def run(command: list[str], env: dict[str, str]) -> None:
    print("\n> " + " ".join(command))
    result = subprocess.run(command, cwd=BACKEND, env=env)
    if result.returncode:
        raise SystemExit(result.returncode)


def main() -> int:
    if not SOURCE_DB.is_file():
        print(f"SQLite source database not found: {SOURCE_DB}", file=sys.stderr)
        return 2

    raw_url = getpass.getpass("Disposable Supabase PostgreSQL connection URL (input hidden): ").strip()
    if not raw_url:
        print("No URL entered; nothing changed.", file=sys.stderr)
        return 2

    try:
        parsed = make_url(raw_url)
    except Exception as exc:
        print(f"Could not parse the connection URL ({type(exc).__name__}); nothing changed.", file=sys.stderr)
        return 2
    if parsed.get_backend_name() not in {"postgres", "postgresql"}:
        print("The URL must be a PostgreSQL connection URL; nothing changed.", file=sys.stderr)
        return 2

    safe_host = parsed.host or "unknown-host"
    safe_db = parsed.database or "unknown-db"
    print(f"Target host: {safe_host}; database: {safe_db}")
    print(f"SQLite source: {SOURCE_DB}")
    print(f"SQLite SHA-256: {hashlib.sha256(SOURCE_DB.read_bytes()).hexdigest()}")
    print("IMPORTANT: continue only if this is your disposable staging project.")
    if input("Type STAGING to confirm the target is disposable: ").strip() != "STAGING":
        print("Cancelled before connecting; nothing changed.")
        return 1

    # Supabase pooler URLs may need the psycopg dialect prefix for SQLAlchemy.
    target_url = raw_url
    if target_url.startswith("postgres://"):
        target_url = "postgresql+psycopg://" + target_url[len("postgres://"):]
    elif target_url.startswith("postgresql://"):
        target_url = "postgresql+psycopg://" + target_url[len("postgresql://"):]

    # Ensure no user-created public tables exist before running Alembic.
    probe = create_engine(target_url, pool_pre_ping=True)
    try:
        with probe.connect() as connection:
            public_tables = set(inspect(connection).get_table_names(schema="public"))
        allowed = {"spatial_ref_sys"}  # may be preinstalled by a Supabase extension
        occupied = sorted(public_tables - allowed)
        if occupied:
            print("Refusing to run: public schema is not empty. Existing tables: " + ", ".join(occupied), file=sys.stderr)
            return 3
    except Exception as exc:
        print(f"Connection/preflight failed ({type(exc).__name__}); no migrations were run.", file=sys.stderr)
        return 4
    finally:
        probe.dispose()

    env = os.environ.copy()
    env["DATABASE_URL"] = target_url
    env["TARGET_DATABASE_URL"] = target_url
    env["SQLITE_SOURCE_PATH"] = str(SOURCE_DB)

    # Alembic schema changes only after the explicit disposable-target confirmation
    # and empty-public-schema check above.
    run([sys.executable, "-m", "alembic", "upgrade", "head"], env)
    run([sys.executable, "-m", "scripts.verify_schema"], env)
    run([sys.executable, "-m", "scripts.migrate_sqlite_to_postgres", "--dry-run"], env)

    print("\nReview every dry-run row count above before proceeding.")
    if input("Type MIGRATE to copy the SQLite data into this disposable target: ").strip() != "MIGRATE":
        print("Stopped after dry run. Schema migrations were applied to the disposable target, but no application rows were copied.")
        return 1

    run([sys.executable, "-m", "scripts.migrate_sqlite_to_postgres"], env)
    run([sys.executable, "-m", "scripts.verify_schema"], env)
    run([sys.executable, "-m", "alembic", "check"], env)
    print("\nRehearsal finished. Review row-count reconciliation and run the application smoke tests before any production cutover.")
    print("The SQLite source database was read only and was not modified by this script.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
