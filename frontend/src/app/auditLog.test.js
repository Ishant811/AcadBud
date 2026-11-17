import { readPlatformAdminFeature } from "../../scripts/source-contracts.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, "..");
const read = (path) => readFileSync(resolve(src, path), "utf8");
const readBackend = (path) => readFileSync(resolve(src, "../../backend/app", path), "utf8");

test("platform and college audit routes use explicit server-side scopes", () => {
  const routes = readBackend("routers/audit_logs.py");
  assert.match(routes, /@router\.get\("\/admin\/audit-events"\)/);
  assert.match(routes, /if not is_platform_admin\(db, user\.id\)/);
  assert.match(routes, /@router\.get\("\/admin\/college-admin\/colleges\/\{college_id\}\/audit-events"\)/);
  assert.match(routes, /not can_administer_college\(db, user\.id, college_id\)/);
  assert.match(routes, /forced_college_id=college_id/);
  assert.match(routes, /limit: int = Query\(default=25, ge=1, le=100\)/);
});

test("audit details redact credential-like keys and bound potentially large payloads", () => {
  const routes = readBackend("services/audit.py");
  assert.match(routes, /_SENSITIVE_KEY_PARTS/);
  assert.match(routes, /\[REDACTED\]/);
  assert.match(routes, /_MAX_DETAILS_BYTES/);
  assert.match(routes, /_MAX_LIST_ITEMS/);
});

test("platform superadmin has a deep-linkable audit tab and college admin uses a scoped viewer", () => {
  const admin = readPlatformAdminFeature();
  const collegeAdmin = read("features/admin/CollegeAdminPage.jsx");
  assert.match(admin, /\["audit", "Audit & activity"\]/);
  assert.match(admin, /tab === "audit" && <AuditSection/);
  assert.match(admin, /<AuditLogPage/);
  assert.match(collegeAdmin, /<AuditLogPage[^>]+scoped/);
  assert.match(collegeAdmin, /collegeId=\{activeGrant\?\.college_id\}/);
  assert.match(collegeAdmin, /href="#college-audit-activity"/);
  assert.match(collegeAdmin, /id="college-audit-activity"/);
});

test("audit viewer includes search, event filters, date range, details and pagination", () => {
  const viewer = read("features/admin/AuditLogPage.jsx");
  for (const part of ["Search events", "Activity category", "Action", "Resource type", "Actor user ID", "From date", "To date", "Apply filters", "View activity record", "Copy transcript", "Download this page", "Previous", "Next", "Retry"]) {
    assert.ok(viewer.includes(part), `audit viewer missing ${part}`);
  }
  assert.match(viewer, /listAuditEvents\(params\)/);
  assert.match(viewer, /listCollegeAuditEvents\(collegeId, params\)/);
  assert.match(viewer, /Showing \$\{first\}–\$\{last\} of \$\{page\.total\} events/);
});

test("admin API builds query parameters for both platform and scoped audit routes", () => {
  const api = read("lib/api/admin.js");
  assert.match(api, /listAuditEvents: \(filters = \{\}\)/);
  assert.match(api, /\/admin\/audit-events/);
  assert.match(api, /listCollegeAuditEvents: \(collegeId, filters = \{\}\)/);
  assert.match(api, /\/admin\/college-admin\/colleges\/\$\{collegeId\}\/audit-events/);
});


test("audit deep links survive navigation from the platform home and direct refresh", () => {
  const routes = read("app/routes.js");
  const routeTests = read("app/routes.test.js");
  assert.match(routes, /"contributors", "audit"/);
  assert.match(routeTests, /section: "audit"/);
  assert.match(routeTests, /"\?section=audit"/);
});
