# AcadBud database migration and deployment safety

This document describes the migration foundation currently included in the project. It is not proof that a live Supabase database has been migrated or deployed.

## Non-negotiable safety rules

- Keep the original SQLite database and a verified backup untouched until cutover is approved.
- Alembic is the only schema migration mechanism. Application startup and seed scripts must not create or alter tables.
- Never reset or empty a non-empty target database to make a migration succeed.
- The generic SQLite-to-PostgreSQL copier supports only matching schemas. Schema transformations require a separate reviewed transformer and reconciliation report.
- Do not expose `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, or `SECRET_KEY` to the frontend.

## New empty database

From `backend/`, set `DATABASE_URL` to the intended database and run:

```bash
alembic upgrade head
python -m scripts.verify_schema
```

For a local development database, use the same commands with the local SQLite `DATABASE_URL`. Then load the supplied CSV data if desired:

```bash
python -m scripts.bootstrap
```

## Existing SQLite database adoption

**Do not blindly run `alembic upgrade head` on an existing database that already has tables.** The first revision is a baseline that creates the current nine-table schema on a fresh database. It does not transform an existing database.

1. Stop application writes and make a byte-for-byte backup of `backend/acadbud.db` (or set `SQLITE_SOURCE_PATH` to the actual source).
2. Verify the backup can be opened and record the source checksum and row counts.
3. Point `DATABASE_URL` at the existing original nine-table database and run the read-only baseline comparison:
   ```bash
   python -m scripts.verify_schema --baseline
   ```
4. If the baseline verifier reports a mismatch, stop. Do not stamp. Resolve the difference with a reviewed migration.
5. Only after the original schema matches exactly, record the baseline revision without running its table-creation operations, then apply subsequent additive migrations:
   ```bash
   alembic stamp 15c1c8b3244e
   alembic upgrade head
   alembic current
   ```
6. Re-run `python -m scripts.verify_schema` and `alembic check` against the upgraded database.

Stamping only records a migration revision; it does not create or change tables. `alembic upgrade head` then applies later reviewed revisions. The schema verifiers are read-only.

## SQLite to an empty PostgreSQL database

1. Create/select an empty PostgreSQL database. Never point this at a database that may contain important records.
2. Set `TARGET_DATABASE_URL` to that database and `DATABASE_URL` to the target, then run `alembic upgrade head` against the target.
3. Run `python -m scripts.verify_schema` with `DATABASE_URL` set to the target.
4. Set `SQLITE_SOURCE_PATH` to the backed-up source and `TARGET_DATABASE_URL` to the target connection URL. Run:
   ```bash
   python -m scripts.migrate_sqlite_to_postgres --dry-run  # preflight only; writes no rows
   python -m scripts.migrate_sqlite_to_postgres          # execute only after reviewing the dry-run report
   ```
5. The copier refuses a target containing rows, unknown source tables, missing target tables, or unapproved schema mismatches. It does not create tables. For the known R001-to-current transition, it leaves the new nullable `users.college_id` unset and creates explicit `legacy_program_mappings` records with `needs_review`; it never guesses a college/cohort/admission year. It preserves primary keys and adjusts PostgreSQL ID sequences.
6. Reconcile per-table row counts, foreign keys, representative question text, deadline dates and ID sequences before switching application traffic.

Other schema differences require a reviewed transformation. Never use column intersection as an implicit transformation policy.

## Startup and production

The API checks that all model tables exist, that required columns are present, and that the database is at the current Alembic head. It never creates tables or adds columns during startup. Run migrations as a controlled deployment step before starting the new application version.

## Recovery and cutover

- Keep the original SQLite source and backup until the new deployment is verified.
- Validate row counts, foreign keys, unique constraints, authentication, syllabus/PYQ behavior, progress and deadlines.
- If the PostgreSQL database accepts new production writes, reverting to SQLite without reconciling those writes can lose data. Document and rehearse the recovery procedure before cutover.
- Do not claim a successful deployment until live health checks and application smoke tests pass.

## Target hosting plan

- Frontend: Vercel.
- FastAPI API and background worker: AWS EC2.
- Relational database and object storage: Supabase PostgreSQL and Supabase Storage.
- Gemini: server-side only, through the backend; add per-user limits, usage tracking, caching and quota/error handling.
- Email: Amazon SES when notification delivery is implemented.

Actual deployment requires user-provided credentials and explicit authorization; none are stored in this repository.
