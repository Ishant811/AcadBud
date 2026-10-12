
import os
from pathlib import Path

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.pool import NullPool

from app.core.config import normalize_database_url, BACKEND_DIR
from app import models  # Register all models
from app.core.database import Base

source_path = Path(
    os.getenv("SQLITE_SOURCE_PATH", str(BACKEND_DIR / "acadbud.db"))
)
target_url = os.getenv("TARGET_DATABASE_URL", "").strip()

if not target_url:
    raise SystemExit("TARGET_DATABASE_URL is not set.")

target_url = normalize_database_url(target_url)

source = create_engine(f"sqlite:///{source_path.resolve()}")
target = create_engine(
    target_url,
    poolclass=NullPool,
    connect_args={"prepare_threshold": None},
)

try:
    source_inspector = inspect(source)
    target_inspector = inspect(target)

    source_tables = set(source_inspector.get_table_names()) - {"alembic_version"}
    target_tables = set(target_inspector.get_table_names())

    print(f"SQLite source: {source_path}")
    print("\nREAD-ONLY ROW COUNT COMPARISON")
    print("-" * 76)
    print(f"{'Table':40} {'SQLite':>12} {'PostgreSQL':>12} {'Status':>8}")
    print("-" * 76)

    differences = []

    with source.connect() as src, target.connect() as dst:
        for table in sorted(source_tables):
            if table not in target_tables:
                print(f"{table:40} {'—':>12} {'MISSING':>12} {'CHECK':>8}")
                differences.append(table)
                continue

            src_count = src.execute(
                text(f'SELECT COUNT(*) FROM "{table}"')
            ).scalar_one()
            dst_count = dst.execute(
                text(f'SELECT COUNT(*) FROM "{table}"')
            ).scalar_one()

            status = "MATCH" if src_count == dst_count else "DIFF"
            print(f"{table:40} {src_count:12} {dst_count:12} {status:>8}")

            if src_count != dst_count:
                differences.append(table)

    print("-" * 76)
    if differences:
        print("Differences found. No data was changed.")
        print("Tables to investigate:", ", ".join(differences))
    else:
        print("All SQLite tables have matching PostgreSQL row counts.")
        print("Note: matching counts do not prove the records are identical.")
finally:
    source.dispose()
    target.dispose()
