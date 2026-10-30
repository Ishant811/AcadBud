# AcadBud audit and activity history

## Purpose

AcadBud uses the existing `audit_events` table as a read-only administrative audit trail. It records material changes such as permission grants/revocations, invitations, registration policy changes, institution/curriculum changes, syllabus publication and scoped overrides, question authoring/verification, and import review. This is not a general-purpose request log, debug log, or login/read-tracking system.

## User interfaces

- **Platform Superadmin:** Admin → Audit & activity. Can review platform-wide events and filter by search text, action, resource type, actor user ID, institution, and inclusive date range. Results are paginated (25 per page in the UI; API cap 100).
- **College Admin:** College control room → activity history. The view is pinned to the selected granted college. A caller cannot widen the selected scope with query parameters.

## Read API

`GET /admin/audit-events`

Requires an explicit `PlatformAdmin` record. Optional query parameters: `q`, `action` (substring match), `resource_type`, `actor_user_id`, `college_id`, `from_date`, `to_date`, `limit`, and `offset`.

`GET /admin/college-admin/colleges/{college_id}/audit-events`

Requires an explicit grant to that college, or an explicit platform-admin grant. Returns records for exactly the path's `college_id`; global and other-college events are never included. Optional filters are `q`, `action`, `resource_type`, `actor_user_id`, `from_date`, `to_date`, `limit`, and `offset`.

Both endpoints return `{ items, total, limit, offset }`. Each item contains the event ID/time, actor ID and current email when available, college, action, resource type/ID, and safe event details. Results sort newest first. Date bounds are interpreted as UTC calendar dates; `to_date` includes that date. Invalid ranges are rejected.

## Security and privacy

- Authorization is enforced in the API; UI navigation is not a security boundary.
- No create/update/delete API exists for audit events; the viewer is read-only.
- Credential-like metadata keys (passwords, tokens, secrets, authorization headers, credentials, API keys, hashes, cookies and session secrets) are redacted at the read boundary. Excessively large metadata is omitted or clipped.
- Question create/edit/delete events record actor and metadata fields, not the question body, answer text, or solution text.
- Audit records may include business metadata such as actor email or resource IDs. Keep access scoped, avoid adding unnecessary personal data to event payloads, and never store raw credentials in event data.

## Schema migration

Revision `c71a6d8e2f90` adds indexes for chronological, college-scoped, action-scoped, and actor-scoped queries. It follows `f18c7a9d2e41`. Apply it through the normal reviewed Alembic migration process for the environment being deployed. Do not run migrations against production/live data without explicit approval and the established backup/review procedure.

## Known scope boundary

This audit trail covers material business/admin changes represented by current `AuditEvent` writers. It does not attempt to capture every page view, every read, all HTTP failures, or low-level server diagnostics; operational logging and alerting are separate concerns. If new sensitive mutations are added, they should write an audit event in the same transaction as the mutation whenever possible and include a regression test for the event and its authorization scope.
