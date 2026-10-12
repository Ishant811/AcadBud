# Frontend brief (paste this into GPT or Kimi at the start)

Project: AcadBud, a student academic assistant (syllabus progress, past papers by topic,
a chart of how often topics appear in official papers, and deadlines).

Stack: React + Vite, JavaScript (not TypeScript), Tailwind CSS, shadcn/ui, Recharts.
Use fetch for API calls. Folders: src/pages, src/components, src/api (one file per backend area),
src/hooks, src/utils. Pages never write raw fetch code; they call functions from src/api.

Backend: FastAPI at http://localhost:8000. The exact endpoints and JSON are in
docs/api-contract.md. Do not invent endpoints or fields. If something is missing, say so.

Login: POST /auth/login returns an access_token. Keep it in memory plus localStorage and send
`Authorization: Bearer <token>` on every signed-in request. On a 401, clear it and show Login.

Design: mobile first (bottom tab bar on phones, sidebar on desktop), also good on desktop,
light and dark themes. Keep one consistent design system across all screens.

How to teach me: one small piece at a time, explain each part in simple words, and wait until
I confirm it works before the next piece.

## Screens, in this order
1. Login and register
2. Home: GET /dashboard (progress per subject, next deadlines)
3. Syllabus: GET /subjects/{id}/syllabus, with a checkbox per topic (PUT /progress/{topic_id})
4. Topic page: two tabs, "PYQs" (category=pyq) and "Practice" (category=practice, with a college filter
   from GET /subjects/{id}/practice-colleges)
5. Frequency panel: GET /subjects/{id}/pyq-frequency (rules below)
6. Deadlines: list, tick done, add a personal deadline

## Frequency panel rules
- Each topic shows a bar, and one line of text that rotates every 3 seconds between:
  1. "In {papers_with_topic} of {total_papers} papers"
  2. "{question_count} questions in the last {years} years"
- One shared timer for the whole panel so all rows change together. Crossfade with a small slide
  (about 300 ms).
- A static line under the chart always shows the base:
  "Based on {total_papers} official papers, {window_start} to {window_end}".
- Tapping a label pauses the rotation and shows the other text.
- If the device has "reduce motion" on, show both texts side by side with no animation.
- Screen readers get one full sentence, not every swap.
- If total_papers is under 3, show "Not enough papers yet" instead of a chart.
- A year switch (3 or 5 years) calls the endpoint again with ?years=3 or ?years=5.

## Maths and pictures in questions
- `question_text` can contain LaTeX between `$...$` (inline) or `$$...$$` (own line), plus line breaks.
  Show it with KaTeX (`npm install katex`, import `katex/dist/katex.min.css`). Split the text on the
  `$...$` and `$$...$$` parts, render those with `katex.renderToString(latex, { throwOnError: false })`,
  and show the rest as normal text with `white-space: pre-wrap`.
- If `image_url` is not null, show the picture under the text. Its address is API base + `image_url`.
  Give it a max-width of 100% so it fits a phone.

## Admin screen (only shown when GET /auth/me returns `is_platform_admin: true`)
One screen for adding and fixing questions:
1. Dropdowns: subject, then topic (from GET /subjects/{id}/syllabus), category (pyq or practice),
   college (practice only), exam year, exam type, question number, marks.
2. A text box for the question, with a **live preview** underneath that renders the LaTeX like students will see it.
3. A picture button: POST /images, then keep the returned `filename` and show a small thumbnail.
4. Save: POST /questions. Show the 409 and 422 messages from the server as-is.
5. A list below (GET /questions with the same filters) where each row has Edit (PATCH) and Delete (DELETE).
Keep the subject, year and exam type selected after saving, so entering a whole paper is fast.
