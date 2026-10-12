# Filling in questions with AI instead of typing

For your two data managers. The idea: photograph the question paper, let GPT, Kimi or Claude turn it into
rows, check them, and load them. Nobody types questions by hand.

## 1. Prepare
- Open the syllabus tab and keep it handy. The AI needs the **topic codes** (for example `PHY101-U1-T1`).
- Take clear photos of the paper, one page per photo, flat and well lit.
- Know the paper's year, exam type (`mid-sem`, `end-sem`, `quiz`, `class-test`), and subject code.

## 2. Ask the AI (copy this, fill the three blanks, attach the photo)
```
Convert the questions in this question paper photo into CSV rows.

Columns, in this order, with this header line:
subject_code,exam_year,exam_type,question_no,question_text,marks,topic_code,category,college,image

Rules:
- subject_code = ____ , exam_year = ____ , exam_type = ____ for every row.
- One row per question or sub-question (1a, 1b, 2a...).
- Write ALL maths in LaTeX between dollar signs: $x^2-5x+6=0$ inline, or $$...$$ on its own line.
  Matrices as \begin{bmatrix} 1&2 \\ 3&4 \end{bmatrix}, determinants as \begin{vmatrix} ... \end{vmatrix}.
- Keep line breaks inside the question as real line breaks. Put the whole question_text in double quotes.
- marks = the number printed next to the question.
- topic_code: choose ONLY from this list, the best match for each question:
  (paste the topic codes and names of the subject here)
- category = pyq (official university paper) or practice (college paper). college is empty for pyq.
- If a question has a diagram, leave image empty and put [DIAGRAM] at the end of the question_text.
- Output only the CSV, nothing else.
```

## 3. Check every row (this is not optional)
AI can drop a minus sign, a bracket or a number. For each row, compare with the photo:
- the question text and the maths (copy the LaTeX into https://katex.org to see it rendered),
- the marks, the year, the exam type,
- the topic code really fits the question.

## 4. Load it
- **Few questions or fixes:** use the admin screen in the app. It has a live maths preview.
- **A whole paper:** save the checked CSV text in a new file, then in the Google Sheet use
  File > Import > Upload > "Append to current sheet" on the `pyqs` tab. Export the tab to `database/seed/pyqs.csv`
  and run `python -m scripts.bootstrap`.

**Do not mix the two ways on the same questions.** Running the import again overwrites the text and marks of
questions that match a row in the CSV, so a fix made in the admin screen would be replaced by the older sheet
text. Rule of thumb: bulk-load from the sheet first, then fix only in the app, and stop re-importing those rows.

## 5. Diagram questions
1. In the admin screen, find the question (the AI marked it with [DIAGRAM]).
2. Upload a cropped picture of the diagram and save. Remove the [DIAGRAM] text.
Or put the picture file in `database/seed/images/` and write its file name in the `image` column of that row.
Pictures must be PNG, JPEG, GIF or WEBP, under 5 MB.
