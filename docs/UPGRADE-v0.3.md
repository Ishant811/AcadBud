# Upgrade to backend v0.3

## What changed
**Security**
- The server refuses to start unless `SECRET_KEY` in `backend/.env` is real (32+ characters, not a placeholder).
- Creating or deleting subjects and programs now needs the admin role. New: `python -m scripts.make_admin email`.
- Shared deadlines can only be created, edited or deleted by admins.
- The database path no longer depends on which folder you start the server from.

**PYQ frequency**
- Counts official university papers only (`category = pyq`). Practice papers are excluded.
- New numbers: `papers_with_topic` and `total_papers` ("3 of 5 papers"), `question_count` and `years_with_topic`
  within the last `years` years (`?years=5`), plus the marks share.
- The response is now an object (`window_start`, `window_end`, `total_papers`, `papers`, `topics`), not a list.

**Questions**
- New columns `category` (`pyq` or `practice`) and `college`.
- `GET /topics/{id}/questions?category=pyq|practice&college=...`
- New: `GET /subjects/{id}/practice-colleges`

**Data loading**
- The import now reads the same tabs your team's Google Sheet has: `program`, `subjects`, `syllabus`, `pyqs`,
  `datesheet`, `deadlines`, as CSV files directly in `database/seed/`.
- Bad rows are skipped and listed (wrong topic code, bad year, unknown exam type, missing college for practice questions).
- Safe to run again and again. Changed text, marks and dates are updated instead of duplicated.

**New**
- `GET /dashboard` (progress per subject and next 5 deadlines in one call)
- The server stops with a clear message if the database file is older than the code.
- `python -m scripts.reset_db --i-understand-this-erases-all-data` destructively rebuilds a local database; do not use it to apply schema changes. Use Alembic migrations instead. `python -m unittest tests.test_backend -v` runs 25 tests.

## How to apply (in the Acode terminal)
```
cp -r /sdcard/Project /sdcard/Project_backup_v02
apk add unzip
unzip -o /sdcard/Download/acadbud-v0.3.zip -d /sdcard/Project
cd /sdcard/Project/backend
source ~/venvs/academic/bin/activate
pip install -r requirements.txt
python -m scripts.reset_db --i-understand-this-erases-all-data
uvicorn app.main:app --reload
```
`reset_db` is needed once because two tables gained columns. It erases the test users and progress.
Your `.env` is untouched. If its SECRET_KEY is shorter than 32 characters, the server will tell you.

The old sample files `database/seed/syllabus/` and `database/seed/pyqs/` are no longer read. You can delete them.
Put the sheet exports directly in `database/seed/` (see `../README.md#sample-seed-data`).

Then register a user through `/docs`, run `python -m scripts.make_admin your@email`, and log in again.

## Not changed
Auth, progress and the syllabus endpoints keep the same shapes. The frontend is not started yet,
so nothing existing breaks.

## Still not included
Linking each student to one program, resource links on assignments, and hosting the backend
(SQLite does not persist on free serverless hosts, so demo from a local run).
