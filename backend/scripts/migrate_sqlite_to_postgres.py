"""Copy the current SQLite database into an empty PostgreSQL database.

Usage (from backend/):
  export TARGET_DATABASE_URL='postgresql+psycopg://...'
  python -m scripts.migrate_sqlite_to_postgres

This script never modifies the SQLite source. It refuses non-empty targets,
unknown source tables, missing required source tables and unapproved schema drift.
The only built-in schema bridge is the reviewed R001-to-current nullable
users.college_id addition. Back up both databases before running it.
"""
import argparse
import os
import sys
from pathlib import Path

from sqlalchemy import create_engine, inspect, literal, select
from sqlalchemy.engine import make_url
from sqlalchemy.pool import NullPool

from app import models  # noqa: F401 - register every model
from app.models import LegacyProgramMapping, Program
from app.core.config import BACKEND_DIR, normalize_database_url
from app.core.database import Base, check_schema


def migrate(sqlite_path: Path, target_url: str, *, dry_run: bool = False) -> dict[str, int]:
    if not sqlite_path.is_file():
        raise FileNotFoundError(f"SQLite source database not found: {sqlite_path}")
    target_url = normalize_database_url(target_url)
    parsed = make_url(target_url)
    if parsed.get_backend_name() == "sqlite":
        raise ValueError("TARGET_DATABASE_URL must be PostgreSQL, not SQLite")

    source = create_engine(f"sqlite:///{sqlite_path.resolve()}")
    target_options = {"connect_args": {"prepare_threshold": None}}
    if parsed.get_backend_name() == "postgresql":
        target_options["poolclass"] = NullPool
    target = create_engine(target_url, **target_options)
    try:
        # Schema is prepared separately with `alembic upgrade head`. This script
        # never creates or alters tables and never modifies the SQLite source.
        target_inspector = inspect(target)
        missing_tables = [table.name for table in Base.metadata.sorted_tables if not target_inspector.has_table(table.name)]
        if missing_tables:
            raise RuntimeError(
                "Target schema is not initialized. Run `alembic upgrade head` against TARGET_DATABASE_URL first. "
                f"Missing tables: {missing_tables}"
            )
        check_schema(target)
        target_tables = [table for table in Base.metadata.sorted_tables if target_inspector.has_table(table.name)]

        source_inspector = inspect(source)
        source_names = set(source_inspector.get_table_names()) - {"alembic_version"}
        model_names = set(Base.metadata.tables)
        unknown_source_tables = source_names - model_names
        required_source_tables = {
            "programs", "subjects", "units", "topics", "questions", "users",
            "progress", "deadlines", "deadline_status",
        }
        missing_source_tables = required_source_tables - source_names
        if missing_source_tables:
            raise RuntimeError(
                "SQLite source is missing required legacy tables: "
                + ", ".join(sorted(missing_source_tables))
                + ". Refusing to silently omit data."
            )
        if unknown_source_tables:
            raise RuntimeError(
                "SQLite source contains tables not represented by the current models: "
                + ", ".join(sorted(unknown_source_tables))
                + ". Refusing to silently omit data."
            )
        for table in target_tables:
            if table.name not in source_names:
                continue
            source_columns = {column["name"] for column in source_inspector.get_columns(table.name)}
            target_columns = {column["name"] for column in target_inspector.get_columns(table.name)}
            target_only = target_columns - source_columns
            source_only = source_columns - target_columns
            # Approved additive bridges from the original R001 SQLite schema to
            # the current schema. These values are explicit, conservative mappings:
            # college_id and scope remain NULL, and old deadlines are marked legacy.
            approved_target_only = {
                "users": {"college_id"},
                "deadlines": {
                    "college_id", "cohort_id", "created_by_id", "publication_status",
                    "approved_by_id", "approved_at",
                },
            }.get(table.name, set())
            if source_only or target_only - approved_target_only:
                raise RuntimeError(
                    f"Schema mismatch for '{table.name}': SQLite columns={sorted(source_columns)}, "
                    f"target columns={sorted(target_columns)}. Only the documented R001-to-current "
                    "nullable identity/scope fields and legacy deadline status are auto-compatible; "
                    "all other schema changes require an explicit transformer."
                )
            for target_only_column in target_only:
                target_column = next(col for col in target_inspector.get_columns(table.name) if col["name"] == target_only_column)
                if table.name == "deadlines" and target_only_column == "publication_status":
                    if target_column["nullable"]:
                        raise RuntimeError("deadlines.publication_status unexpectedly allows NULL; refusing migration.")
                    continue  # populated explicitly as 'legacy' below
                if not target_column["nullable"]:
                    raise RuntimeError(
                        f"Target-only column {table.name}.{target_only_column} is required; "
                        "refusing to guess its value."
                    )

        # Never merge blindly into a database that may already contain real data.
        with target.connect() as connection:
            occupied = []
            for table in target_tables:
                if connection.execute(select(table).limit(1)).first() is not None:
                    occupied.append(table.name)
            if occupied:
                raise RuntimeError(
                    "Target database is not empty. Refusing to merge into tables: "
                    + ", ".join(occupied)
                    + ". Use a fresh Supabase project/database or empty it deliberately after backing it up."
                )

        # Read-only preflight: validate every source/target table and the explicit
        # column bridges above, then report expected source row counts without writing.
        source_counts = {}
        for table in Base.metadata.sorted_tables:
            if table.name in source_names:
                with source.connect() as source_connection:
                    source_counts[table.name] = source_connection.exec_driver_sql(
                        f'SELECT COUNT(*) FROM "{table.name}"'
                    ).scalar_one()
        if dry_run:
            print("DRY RUN PASSED: source/target schema compatibility and empty-target checks passed.")
            for name, count in sorted(source_counts.items()):
                print(f"WOULD COPY {name}: {count} row(s)")
            print("No rows were written. Run again without --dry-run only after reviewing this report.")
            return source_counts

        copied = {}
        with source.connect() as source_connection, target.begin() as target_connection:
            for target_table in Base.metadata.sorted_tables:
                name = target_table.name
                if name not in source_names:
                    print(f"SKIP {name}: not present in SQLite source")
                    continue
                source_column_names = {column["name"] for column in source_inspector.get_columns(name)}
                columns = [column.name for column in target_table.columns if column.name in source_column_names]
                source_table = source_connection.exec_driver_sql(
                    f'SELECT {", ".join(chr(34) + c + chr(34) for c in columns)} FROM "{name}"'
                )
                rows = source_table.mappings().all()
                if rows:
                    payload = [{column: row[column] for column in columns} for row in rows]
                    if name == "deadlines" and "publication_status" not in source_column_names:
                        for row in payload:
                            row["publication_status"] = "legacy"
                    for start in range(0, len(payload), 500):
                        target_connection.execute(
                            target_table.insert(), payload[start : start + 500]
                        )
                copied[name] = len(rows)
                print(f"COPIED {name}: {len(rows)} row(s)")

            # When importing an R001 SQLite source, the schema migration backfill ran
            # before the legacy programs were copied. Create explicit review rows
            # now; never infer a college ID or admission year from the old fields.
            if "programs" in copied and target_inspector.has_table("legacy_program_mappings"):
                program_table = Program.__table__
                mapping_table = LegacyProgramMapping.__table__
                mapping_query = select(
                    program_table.c.id,
                    program_table.c.college,
                    program_table.c.branch,
                    program_table.c.year,
                    program_table.c.semester,
                    literal("needs_review"),
                ).select_from(program_table).where(
                    ~select(mapping_table.c.program_id)
                    .where(mapping_table.c.program_id == program_table.c.id)
                    .exists()
                )
                target_connection.execute(
                    mapping_table.insert().from_select(
                        ["program_id", "legacy_college_label", "legacy_branch", "legacy_year", "legacy_semester", "review_status"],
                        mapping_query,
                    )
                )
                mapping_count = target_connection.execute(
                    select(mapping_table.c.program_id).select_from(mapping_table)
                ).all()
                print(f"LEGACY MAPPINGS: {len(mapping_count)} row(s), all requiring explicit review unless already mapped")

        if parsed.get_backend_name() == "postgresql":
            # Explicitly imported integer IDs can leave SERIAL sequences behind.
            preparer = target.dialect.identifier_preparer
            with target.begin() as connection:
                for table in Base.metadata.sorted_tables:
                    if table.name not in copied or "id" not in table.columns:
                        continue
                    if not table.c.id.primary_key:
                        continue
                    quoted_table = preparer.quote(table.name)
                    # setval's third argument means the next nextval returns max(id)+1.
                    connection.exec_driver_sql(
                        f"SELECT setval(pg_get_serial_sequence('public.{table.name}', 'id'), "
                        f"COALESCE((SELECT MAX(id) FROM {quoted_table}), 1), "
                        f"EXISTS (SELECT 1 FROM {quoted_table}))"
                    )
        # Reconcile copied row counts before reporting success. Target-only feature
        # tables should remain empty unless the source had matching rows.
        with target.connect() as connection:
            mismatches = []
            for name, expected in copied.items():
                actual = connection.exec_driver_sql(f'SELECT COUNT(*) FROM "{name}"').scalar_one()
                if actual != expected:
                    mismatches.append(f"{name}: expected {expected}, found {actual}")
            if mismatches:
                raise RuntimeError("Post-copy row-count reconciliation failed: " + "; ".join(mismatches))
        print("Migration complete. Row counts reconciled. Verify application behavior before switching traffic.")
        return copied
    finally:
        source.dispose()
        target.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description="Copy AcadBud SQLite data into an empty, Alembic-migrated PostgreSQL database.")
    parser.add_argument("--dry-run", action="store_true", help="validate source/target schema and emptiness without writing rows")
    args = parser.parse_args()
    source_value = os.getenv("SQLITE_SOURCE_PATH", str(BACKEND_DIR / "acadbud.db"))
    target_url = os.getenv("TARGET_DATABASE_URL", "").strip()
    if not target_url:
        print("Set TARGET_DATABASE_URL to your Supabase PostgreSQL connection URL.", file=sys.stderr)
        raise SystemExit(2)
    migrate(Path(source_value), target_url, dry_run=args.dry_run)


if __name__ == "__main__":
    main()
