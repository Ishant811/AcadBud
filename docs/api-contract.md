# AcadBud API Contract
Version 0.6 (10 Oct 2026)

Source of truth for frontend and backend. If either side needs to deviate, update THIS file first, then the code.
Live, testable version: `http://localhost:8000/docs`

## Conventions

- Base URL while developing: `http://localhost:8000`
- All bodies and responses are JSON. IDs are integers. Dates look like `"2026-10-15"`.
- Success codes: 200 GET/PATCH/PUT, 201 POST, 204 DELETE (no body).
- Errors always look like `{ "detail": "human readable message" }`. A 422 (invalid input) has a list in `detail`.
- Signed-in routes need the header `Authorization: Bearer <access_token>`.
  - No or bad token: 401. Signed in but not allowed (not an admin, or a shared deadline): 403.
- Legacy `role` values may still appear for compatibility, but authorization uses an explicit `platform_admins` grant. `GET /auth/me` returns `college_id` and `is_platform_admin`; never rely on the legacy `role` field for permissions.
- Subject `type`: `theory` or `lab`. Exam types: `mid-sem`, `end-sem`, `quiz`, `class-test`.
- Question `category`: `pyq` (official university papers) or `practice` (college papers). **Only `pyq` counts for frequency.**

---

## Auth

### POST /auth/register
Body `{ "email": "a@b.com", "password": "at least 8 chars" }` → 201 `{ "access_token": "...", "token_type": "bearer" }`
409 if the email is already registered.

### POST /auth/login
Body `{ "email", "password" }` → 200 same token shape. 401 on a wrong email or password.

### GET /auth/me  (signed in)
→ `{ "id": 1, "email": "a@b.com", "role": "student" }`

---

## Syllabus (public)

### GET /programs
→ `[ { "id": 1, "college": "My College", "branch": "CSE", "year": 1, "semester": 1 } ]`

### GET /subjects?program_id=1
`program_id` is optional. → `[ { "id": 1, "program_id": 1, "code": "PHY101", "name": "Physics", "type": "theory" } ]`

### GET /subjects/{subject_id}
→ one subject (same shape). 404 if not found.

### GET /subjects/{subject_id}/syllabus
→ the subject plus its units and topics:
```json
{
  "id": 1, "program_id": 1, "code": "PHY101", "name": "Physics", "type": "theory",
  "units": [
    { "id": 1, "number": 1, "title": "Wave Optics",
      "topics": [ { "id": 1, "code": "PHY101-U1-T1", "name": "Interference" } ] }
  ]
}
```
For labs, unit 1 is "Experiments" and each topic is an experiment.

### GET /topics/{topic_id}/questions?category=pyq&college=
`category` is `pyq` (default) or `practice`. `college` only filters practice questions. Newest year first.
```json
[ { "id": 1, "topic_id": 1, "exam_year": 2025, "exam_type": "end-sem", "question_no": "5a",
    "question_text": "Find $A^{-1}$ for\n$$A=\\begin{bmatrix}2&1\\\\1&1\\end{bmatrix}$$",
    "marks": 5, "category": "pyq", "college": null,
    "image": null, "image_url": null } ]
```
- `question_text` can hold **line breaks** and **LaTeX maths** between `$...$` (inline) or `$$...$$` (own line). Render it with KaTeX and `white-space: pre-wrap` (see `docs/frontend-brief.md`).
- `image_url` is relative, for example `/uploads/3f2a....png`. Load it from the API address: `http://localhost:8000` + `image_url`.
- 404 if the topic does not exist. An empty list means the topic has no questions yet.

### GET /subjects/{subject_id}/practice-colleges
→ `[ "Another College", "Sample Institute" ]`  (colleges that have practice questions for this subject, for a filter menu)

### GET /subjects/{subject_id}/pyq-frequency?years=5
Counts official papers only. `years` is optional (1 to 20, default 5). "Last y years" is counted back from the newest year we have papers for, not from today. A "paper" is one exam: year plus exam type, for example 2024 end-sem.
```json
{
  "window_start": 2021, "window_end": 2025,
  "total_papers": 5,
  "papers": [ { "exam_year": 2025, "exam_type": "end-sem" } ],
  "topics": [
    { "topic_id": 1, "code": "PHY101-U1-T1", "name": "Interference",
      "papers_with_topic": 3, "question_count": 4, "years_with_topic": 2,
      "total_marks": 17, "weightage": 51.5 }
  ]
}
```
- Topics come most frequent first. Topics with no questions are included with zeros.
- "In 3 of 5 papers" = `papers_with_topic` of `total_papers`. "4 questions in the last 5 years" = `question_count` and `years` (or `window_start` to `window_end`).
- `weightage` is the topic's share of all official marks in the window, in percent.
- With no papers at all: `window_start` and `window_end` are `null`, `total_papers` is 0.
- Always show the base on screen, for example "Based on 5 official papers, 2021 to 2025", and show "not enough papers yet" when `total_papers` is small (suggested: under 3).

---

## Progress (signed in)

### GET /progress
→ `[ { "id": 1, "topic_id": 1, "done": true } ]`  (only your own; topics you never touched are absent)

### PUT /progress/{topic_id}
Body `{ "done": true }` → the saved row. 404 if the topic does not exist.

---

## Deadlines (signed in)

Deadline object:
```json
{ "id": 1, "type": "exam", "title": "Physics mid-sem exam", "subject_id": 1,
  "due_date": "2026-10-15", "source": "datesheet", "notes": "Starts at 10:00",
  "owner_id": null, "done": false }
```
- `type` is `assignment`, `exam` or `personal`.
- `owner_id` is `null` for shared deadlines (everyone sees them) and your own id for personal ones. You never see other students' personal deadlines.
- `done` is YOUR tick, so shared deadlines can be done for you and not for others.
- `source` is `datesheet`, `team` or `user`.

### GET /deadlines?type=&subject_id=&upcoming=true
All filters optional. Soonest first. `upcoming=true` hides past dates.

### POST /deadlines
Body `{ "type", "title", "subject_id" (optional), "due_date", "notes" (optional), "shared": false }` → 201 deadline.
`shared: true` needs an explicit platform-admin grant (403 otherwise). 404 if the subject does not exist.

### PATCH /deadlines/{id}
Any of `type`, `title`, `subject_id`, `due_date`, `notes`. 403 if it is shared and you are not a platform admin. 404 if not found or not visible to you.

### PUT /deadlines/{id}/done
Body `{ "done": true }` → deadline. Works for shared and personal deadlines.

### DELETE /deadlines/{id}
204. Same permission rules as PATCH.

---

## Dashboard (signed in)

### GET /dashboard
Everything the home screen needs in one request:
```json
{
  "overall_percent": 30,
  "subjects": [
    { "subject_id": 1, "code": "PHY101", "name": "Physics", "type": "theory",
      "topics_total": 5, "topics_done": 2, "percent": 40 }
  ],
  "next_deadlines": [ { "...": "deadline objects, upcoming and not done, max 5" } ]
}
```

---

## Questions and pictures (admin only)

For the admin screen. All of these need a token for a user with an explicit platform-admin grant (401 without a token, 403 without that grant).

### GET /questions?subject_id=&topic_id=&category=&exam_year=&search=&limit=50&offset=0
Find questions to check or fix. All filters optional. Newest year first. `limit` is 1 to 200. `search` looks inside the question text.
Returns the same question objects as above.

### POST /questions
```json
{ "topic_id": 1, "exam_year": 2024, "exam_type": "end-sem", "question_no": "2a",
  "question_text": "Explain Young's double slit experiment", "marks": 5,
  "category": "pyq", "college": null, "image": null }
```
→ 201 the question. `category` defaults to `pyq`, `college` and `image` are optional.
- `exam_type`: `mid-sem`, `end-sem`, `quiz` or `class-test`. `exam_year`: 1990 to 2100. `marks`: 0 to 100.
- `practice` questions need a `college`. For `pyq` the college is ignored.
- 409 if the same question already exists (same topic, year, exam type, number, category and college).
- 404 if the topic does not exist. 422 if the picture was not uploaded first.

### GET /questions/{id}
One question. 404 if not found.

### PATCH /questions/{id}
Send only the fields to change (same fields as POST). `"image": null` removes the picture. Same errors as POST.

### DELETE /questions/{id}
204. The picture file is deleted too when no other question uses it.

### POST /images
Upload a picture as **multipart form data**, field name `file` (PNG, JPEG, GIF or WEBP, up to 5 MB).
```js
const form = new FormData();
form.append("file", fileFromInput);
fetch(API + "/images", { method: "POST", headers: { Authorization: "Bearer " + token }, body: form });
```
→ 201 `{ "filename": "3f2a....png", "url": "/uploads/3f2a....png" }`
Send `filename` as `image` when you create or edit a question. Do not set a `Content-Type` header yourself, the browser adds it.
422 if the file is empty, too big, or not a real picture. The same picture uploaded twice is stored once.

### GET /uploads/{filename}
Public. Serves the picture files.

## Other admin endpoints

| Endpoint | What it does |
|---|---|
| `POST /programs` | body `{ college, branch, year (1-5), semester (1-2) }` |
| `POST /subjects` | body `{ program_id, code, name, type }`. 409 if the code exists. |
| `DELETE /subjects/{id}` | 409 if it still has units or deadlines |
| `POST /deadlines` with `"shared": true` | shared deadline |

Grant platform-admin access with `python -m scripts.make_admin you@example.com` (register first). This writes an explicit `platform_admins` record; legacy `users.role` alone grants no administrative authority.

## Other
- `GET /health` → `{ "status": "ok" }`

## My context, announcements, and notifications (new foundation)

### `GET /me/context`
Returns the authenticated user's college context, `is_platform_admin`, active cohort memberships, semester offerings, and explicit faculty assignments. `GET /me/classes` and `GET /me/assignments` return the corresponding lists.

### `GET /announcements`
Returns published announcements for the user's college and accessible cohort(s). Platform admins without a college membership must pass `college_id` explicitly. A user cannot select another college by changing a query parameter.

### `POST /announcements`
Publishes an announcement immediately after authorization checks. CRs may publish only to their active cohort; faculty need an active assignment in the target cohort; only platform admins may publish college-wide announcements. Platform admins without a college membership must provide `college_id`. Cohort and college ownership are checked server-side. Successful publication creates in-app notification records for the intended recipients and an audit event.

### `PATCH /announcements/{announcement_id}` and `DELETE /announcements/{announcement_id}`
Only the author with continuing authorization or a platform admin may edit/withdraw. Delete is a soft withdrawal; the record remains for auditability.

### Notifications
- `GET /notifications?unread_only=false&limit=50` returns only the current user's notifications.
- `GET /notifications/unread-count` returns the current user's unread count.
- `PATCH /notifications/{notification_id}/read` marks one owned notification read; records owned by other users return 404.
- `POST /notifications/read-all` marks the current user's unread notifications read.

### College and cohort administration (platform admin only)

All endpoints below require a signed-in account with an explicit `platform_admins` grant. The legacy `users.role` field is not sufficient.

- `POST /admin/colleges` body `{ "name": "Example College", "slug": "example-college" }` creates a college. Slugs must be lowercase URL-safe values; duplicate slugs return 409.
- `POST /admin/cohorts` body `{ "college_id": 1, "branch": "CSE", "admission_year": 2026, "graduation_year": 2030 }` creates a stable intake cohort. Graduation cannot precede admission.
- `POST /admin/semester-offerings` body `{ "cohort_id": 1, "semester": 1, "academic_year": "2026-2027", "is_active": true }` records semester progression separately from the cohort.
- `POST /admin/memberships` body `{ "user_id": 2, "cohort_id": 1, "role": "cr" }` or `role: "student"` assigns a user to one cohort and sets their college. Accounts cannot have two active memberships or be assigned across colleges.
- `DELETE /admin/memberships/{membership_id}` deactivates a membership without deleting history. An inactive membership can be reassigned through `POST /admin/memberships`.
- `POST /admin/faculty-assignments` body `{ "user_id": 3, "cohort_id": 1, "subject_id": 4 }` grants faculty scope for one subject in one cohort.
- `DELETE /admin/faculty-assignments/{assignment_id}` deactivates that explicit grant. It does not grant access to other subjects or cohorts.

Creation and deactivation actions are audited. A user account belongs to at most one college; faculty accounts and class-member accounts must be separate.

### Official deadline proposal and approval workflow

- `POST /deadlines/proposals` body `{ "cohort_id": 1, "type": "exam", "title": "Midterm", "subject_id": 4, "due_date": "2026-11-10", "notes": "Bring ID" }`. Only the active CR of that cohort can submit an official `assignment` or `exam` proposal. It starts as `pending_approval`; it is not published to the class.
- `GET /deadlines/proposals/pending` lists only proposals the signed-in faculty member can review through explicit cohort/subject assignment. Platform admins can review all pending proposals.
- `POST /deadlines/proposals/{id}/decision` body `{ "decision": "approved", "note": "Verified" }` or `decision: "rejected"`. Only assigned faculty or a platform admin may decide. A proposal can be decided once; each decision is recorded in approval history and audit events.
- `GET /deadlines/class` returns published official deadlines for the user's active cohort(s), including explicit faculty scopes.
- `PUT /deadlines/class/{id}/done` body `{ "done": true }` records the current student's own completion tick for a published deadline in their cohort.

Submitting a proposal notifies only faculty assigned to its target scope. Approval notifies the cohort's active members. Pending/rejected proposals are not returned as published class deadlines and are filtered out of the legacy personal-deadline list.

The syllabus-version selection/override APIs, bookmarks, personalized study plan, Gemini adapter and PDF-import processing worker remain to be implemented.


## Versioned syllabus APIs (new)

- `GET /syllabus-versions` lists published shared catalog versions only.
- `POST /admin/syllabus-versions` creates a draft `{ "code", "title", "academic_year", "source"? }`.
- `POST /admin/syllabus-versions/{version_id}/subjects` adds a canonical subject with `position` and optional version-level code/name/type overrides.
- `POST /admin/syllabus-version-subjects/{version_subject_id}/units` adds a canonical unit with position and optional title override. The unit must belong to the selected canonical subject.
- `POST /admin/syllabus-version-units/{version_unit_id}/topics` adds a canonical topic with position and optional name override. The topic must belong to the selected canonical unit.
- `POST /admin/syllabus-versions/{version_id}/publish` publishes a draft only when it contains at least one subject and every included subject/unit has child syllabus content. Published versions are immutable.
- `PUT /admin/cohorts/{cohort_id}/syllabus-selection` body `{ "syllabus_version_id": 1, "effective_from": "2026-09-01" }` selects a published version for the cohort and deactivates its previous active selection.
- `GET /me/syllabus?cohort_id=1` returns the selected version's nested subject/unit/topic structure. If omitted, `cohort_id` is inferred only when the user has exactly one active cohort scope. Users must be members of the cohort or have a faculty assignment there; cross-college access returns 404.
- `PATCH /admin/syllabus-selections/{selection_id}/subjects/{version_subject_id}` accepts college-level `code_override`, `name_override`, and `type_override`.
- `PATCH /admin/syllabus-selections/{selection_id}/units/{version_unit_id}` accepts `title_override` and `position_override`.
- `PATCH /admin/syllabus-selections/{selection_id}/topics/{version_topic_id}` accepts `name_override`, `position_override`, and `is_excluded`. Excluded topics are omitted from that cohort's read model.

Override endpoints require the version item to belong to the selected version. Only the active selection can be changed; historical selections are immutable. All catalog mutation endpoints require explicit platform-admin authorization and create audit events. Canonical subject/unit/topic IDs are retained in responses so progress and PYQ mapping can continue to use stable identities.


## Bookmarks and study plan (new)

### Bookmarks

- `GET /bookmarks` returns only the current user's saved questions, with subject/topic names and exam metadata.
- `POST /bookmarks` body `{ "question_id": 12 }` creates a bookmark. 404 if the question does not exist; 409 if the user already bookmarked it.
- `DELETE /bookmarks/{bookmark_id}` removes an owned bookmark. Other users' bookmark IDs return 404.

### Study plan

- `GET /study-plan?start_date=2026-10-12&end_date=2026-10-18&status=planned` lists only the current user's items. Date and status filters are optional.
- `POST /study-plan` body `{ "title": "Revise matrices", "scheduled_for": "2026-10-12", "topic_id": 3, "priority": 1, "notes": "Practice eigenvalues" }` creates a personal item. `topic_id` is optional; priority is 1 (highest) to 3.
- `PATCH /study-plan/{item_id}` updates an owned item. Marking an item completed records `completed_at`; returning it to planned/skipped clears that timestamp.
- `DELETE /study-plan/{item_id}` deletes an owned item. Other users' IDs return 404.
- `POST /study-plan/generate` body `{ "start_date": "2026-10-12", "end_date": "2026-10-18", "items_per_day": 2 }` generates up to 90 days of study items from incomplete syllabus topics. It prioritizes topics that appeared in more distinct official PYQ papers, excludes topics marked complete and topics already planned in the range, and never overwrites existing plans. This is a transparent deterministic heuristic, not an AI-generated plan; the response explains the basis and reports the created count.

## AI study assistant (added in Phase 8)

`POST /ai/task` requires a bearer token. JSON body: `{"task":"explain|summarize|make_quiz","content":"...","level":"beginner"}`. The task and content are bounded; unsupported tasks and oversized content are rejected. `make_quiz` returns structured JSON. Provider keys are backend-only. Request content is sent to Google's Gemini API when a cache hit is unavailable. Responses are cached in the database with an expiry, and provider calls are limited per user per day. Expected errors: `429` daily limit, `502` provider failure, `503` missing AI configuration.

## PDF imports (added in Phase 8)

- `POST /imports/pdf` — authenticated multipart upload using field `file`; returns `202` and a queued job.
- `GET /imports/pdf` — list the caller's jobs only.
- `GET /imports/pdf/{job_id}` — read one of the caller's jobs only; another user's job is returned as `404`.

Uploads are checked for extension, content type, PDF signature and size, and stored under a generated filename in private `PDF_IMPORT_DIR`. The worker command `python -m scripts.process_pdf_imports` extracts selectable text and creates AI-suggested candidate questions with source-page hints. Results are marked `needs_review`; no question is published automatically. OCR and review/approval/import endpoints are not yet implemented. Do not expose the private directory through static-file hosting.


## Frontend integration notes (Phase 9)

The React/Vite app uses `VITE_API_URL` as its only public API setting and stores the bearer token in browser `sessionStorage`. Available screens include Home, Subjects, Papers, Deadlines, Study Planner, Announcements/Notifications, AI Study Buddy, PDF Imports, Bookmarks and Account Settings. User accounts must be assigned to a college/cohort by the setup workflow before class-scoped content is available. PDF import consent is required as a multipart `consent_to_ai_processing=true` field.

## Onboarding invitations (Phase 10)

### GET /admin/colleges and GET /admin/cohorts
Platform-admin-only lookup endpoints used by the onboarding screen. Cohorts may be filtered with `?college_id=<id>`.

### POST /admin/invitations
Platform-admin-only. Creates a single-use invitation for a cohort. Example body:

```json
{"email":"student@college.edu","role":"student","cohort_id":12,"expires_in_days":7}
```

`role` may be `student`, `cr`, or `faculty`. Faculty invitations require `subject_id`; non-faculty invitations must not include it. The response contains the raw `invitation_token` exactly once. Only its SHA-256 hash is stored. Deliver the token securely out-of-band; automatic email delivery is not configured. Previous unused invitations for the same email are revoked when a new invitation is issued. `GET /admin/invitations` lists metadata only; `POST /admin/invitations/{id}/revoke` revokes an unused token.

### POST /auth/register (invitation-aware)
The normal body remains `{ "email", "password" }`. An optional `invitation_token` binds registration to the exact invited email and cohort. Redemption creates the correct student/CR membership or explicit faculty subject assignment in the same transaction. Tokens expire, can be revoked, and are single-use; mismatched, expired, revoked or used tokens return 400. Registration without an invitation still creates an unassigned account.

## PDF candidate review (Phase 10)

### GET /admin/imports/pdf?status_filter=needs_review&limit=50
Platform-admin-only queue for reviewing imports across accounts. The response includes uploader email but never includes the private storage path.

### POST /imports/pdf/{job_id}/review
Platform-admin-only. Each request records one or more decisions. Rejected candidates are marked rejected; accepted candidates require a reviewed `topic_id`, `exam_year`, supported `exam_type`, `question_no`, `question_text`, `marks`, and category. `practice` candidates require a college; official `pyq` candidates cannot be assigned one. The server validates all decisions before inserting questions, records an audit event, and keeps the job in `needs_review` until every candidate has a decision. Generated content is never imported automatically.

## Audit and activity history

The existing `audit_events` ledger is exposed through two read-only endpoints:

- `GET /admin/audit-events` — requires an explicit platform-admin grant; supports `q`, `action` (substring), `resource_type`, `actor_user_id`, optional `college_id`, `from_date`, `to_date`, `limit` (1–100) and `offset`.
- `GET /admin/college-admin/colleges/{college_id}/audit-events` — requires a grant to the exact college or platform-admin access. The path pins the college scope and cannot be widened by query parameters. It supports the same filters except `college_id`.

Both endpoints return `{ items, total, limit, offset }` with newest events first. `from_date` and `to_date` are inclusive UTC calendar-date filters. Credential-like keys in stored event metadata are redacted at read time, and overly large metadata is omitted. The endpoints do not allow audit-event creation, update or deletion. See [`audit-activity.md`](audit-activity.md) for implementation scope, privacy and deployment notes.
