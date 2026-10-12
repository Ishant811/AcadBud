# Importing the team's Google Sheets exports safely

The archive did not contain the real team spreadsheet exports, so the mapping in `docs/google-sheets-mapping.template.json` is a starting point—not a claim that the team's tabs/headers have already been matched.

1. Export each source tab as CSV. Name the files `program.csv`, `subjects.csv`, `syllabus.csv`, `pyqs.csv`, `deadlines.csv`, and `datesheet.csv` (or edit the mapping JSON filenames).
2. Run a read-only preview:

   ```bash
   cd backend
   python -m scripts.preview_sheet_exports --input-dir /path/to/google-sheet-exports --output /tmp/acadbud-sheet-preview.json
   ```

3. Inspect the report for missing files, unmapped headers, blank required cells and duplicate business keys. Adjust the aliases in the mapping JSON to the exact exported header names. If the sheet has a column whose meaning is ambiguous, resolve that with the team before mapping it.
4. Preserve the raw exports and the preview report. Do not seed/import while the report contains errors or unresolved ambiguities.
5. Only after review should the canonicalized rows be fed into the existing seed/import scripts. Run against a backup or disposable database first, compare row counts and sampled records, and keep the original source untouched.

The preview script never connects to a database and never writes imported records. It includes `deadlines.csv` as a first-class tab; it does not silently interpret an arbitrary tab as deadlines.
