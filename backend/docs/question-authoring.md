# Question-bank authoring

AcadBud supports direct GUI authoring and bulk CSV import. Both paths use the same question validation and persistence service.

## GUI workflow

A platform administrator can grant authoring access to a registered contributor from **Settings → Question-bank contributors**. Contributors then see the **Question bank** workspace. Access is checked on the backend for every question-management and image-upload endpoint; hiding the navigation item is not the security boundary.

The editor supports descriptive, single-correct MCQ, multiple-correct MCQ, numerical, and matrix/table question types. Long text and line breaks are preserved. LaTeX delimiters (`$...$` and `$$...$$`) are stored verbatim in question text, options, answers and solutions. Images are uploaded separately and referenced by their generated filename. Matrix data is stored as rectangular JSON rows.

Correct option flags, expected answers and solutions are available only through question-authoring endpoints. Student-facing question responses intentionally omit the answer key and solution fields.

## CSV import

`POST /questions/import-csv` accepts multipart form data with a `.csv` file. Limits: 10 MB and 500 rows per import. The response reports `created`, `duplicates`, and row-specific `errors`; successful rows are retained if other rows fail validation.

Required columns:

- `subject_code`
- `topic_code`
- `exam_year`
- `exam_type`
- `question_no`
- `question_text`
- `marks`

Optional columns:

- `paper_code` — distinguishes multiple official sets with the same year and exam type
- `category` (`pyq` or `practice`, defaults to `pyq`)
- `college` (required for `practice`)
- `image` (an already uploaded image filename)
- `question_type` (`descriptive`, `single_choice`, `multiple_choice`, `numerical`, `matrix`)
- `options_json` — JSON array such as `[ {"key":"A","text":"Option A","is_correct":true}, {"key":"B","text":"Option B","is_correct":false} ]`
- `matrix_data_json` — rectangular JSON array of arrays, e.g. `[["a","b"],["c","d"]]`
- `answer_text`
- `solution_text`

A paper is counted for official PYQ frequency only when `category=pyq`. Frequency identifies a paper by year, exam type and optional `paper_code`. Legacy questions without a code remain grouped by year and exam type.

The local seed script (`python -m scripts.seed_pyqs`) remains supported. Existing CSV exports without `paper_code` continue to work.
