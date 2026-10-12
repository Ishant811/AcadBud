# Disposable Supabase PostgreSQL rehearsal

This is an operator-run rehearsal. It does not connect to a database until you run it locally and enter the connection URL. Do not paste credentials into ChatGPT or commit them to the repository.

## Windows PowerShell

1. Extract this ZIP to a normal local folder.
2. Open PowerShell in the extracted `AcadBud` folder.
3. Create and activate a virtual environment, then install backend dependencies:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r .\backend\requirements.txt
```

4. Run the guided rehearsal:

```powershell
python .\deploy\rehearse_disposable_supabase.py
```

Paste the disposable project's PostgreSQL connection URL only into the hidden prompt. Prefer the Supabase connection option recommended for persistent migrations; if the direct host is not reachable from your network, use the session-mode pooler URL. Do not use a production project's URL.

The script checks that the public schema is empty before applying Alembic migrations. It then validates the schema and prints a read-only migration dry-run. It requires a second explicit `MIGRATE` confirmation before copying any application rows. It never prints the password, writes credentials to a file, or modifies the SQLite source database.

## What success means

A successful script run means migrations applied to the disposable target, the data-copy script completed, row counts reconciled, and Alembic/schema checks passed. It does **not** by itself prove all app workflows work against PostgreSQL. Follow with authenticated API tests for login, college/cohort isolation, syllabus selection, questions, deadlines, announcements, bookmarks, plans and PDF privacy.

If the script refuses the target because public tables already exist, stop. Do not drop tables to force the rehearsal through. Verify you selected the disposable project and create a genuinely fresh test project/database if needed.
