# Upgrade to backend v0.4

## What's new
- **Admin question screen support:** `GET/POST/PATCH/DELETE /questions` and `POST /images` (admins only).
- **Pictures on questions** for diagrams and circuits. New `image` and `image_url` fields. Pictures are saved in
  `backend/uploads/` and served at `/uploads/...`.
- **Maths and line breaks:** `question_text` can hold multiple lines and LaTeX. It was already stored safely, and
  this version has tests that prove matrices, determinants and equations survive saving and the CSV import.
- **No more rebuilds for new optional columns.** The server adds them to your existing database and keeps all data.
  Your users, progress and questions stay. (`reset_db` is not needed for this upgrade.)
- CSV import: optional `image` column in `pyqs.csv` (picture file placed in `database/seed/images/`).
- Questions now also return `topic_id`. Everything else in the API is unchanged.
- Tests no longer use `database/seed`, they use their own copy of the sample data, so your real data never breaks them.
- New docs: `ai-data-entry.md` (the AI + checking workflow for your data managers). Updated: `api-contract.md` (v0.4), `frontend-brief.md`.

## Important: this zip contains no seed CSVs
Your real data in `database/seed/` is not touched.

## How to apply
**Windows (VS Code terminal):**
1. Extract `acadbud-v0.4.zip`, then copy the `backend` and `docs` folders over the ones in `D:\dev\AcadBud`,
   choosing "Replace the files in the destination". Your `.env` and `acadbud.db` stay, they are not in the zip.
2. Stop the server (Ctrl+C), then:
```
cd D:\dev\AcadBud\backend
& $HOME\venvs\acadbud\Scripts\Activate.ps1
pip install -r requirements.txt
python -m unittest tests.test_backend tests.test_admin_content
uvicorn app.main:app --reload
```
`pip install` adds `python-multipart`, which picture upload needs. The tests should end with `OK`.

3. Check in `http://localhost:8000/docs`: there are new **Questions (admin)** and **Images (admin)** sections. Log in
   as your admin account (Authorize with the token) and try `POST /questions`.

## Also add to .gitignore
```
backend/uploads/
```
Back up the `uploads` folder yourself (copy it to Drive), because Git will ignore it.
