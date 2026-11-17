import test from "node:test";
import assert from "node:assert/strict";
import { auditFacts, auditTranscript, auditPageTranscript, auditDate, auditValue } from "./auditPresentation.js";

const event = {
  id: 7, action: "question.updated", title: "Question updated", resource_type: "question", resource_id: "31",
  actor_label: "Content administrator", target_label: "Question #31", college_name: "Example college", record_version: 1,
  created_at: "2026-11-15T12:00:00", changes: [
    { field: "marks", before: 2, after: 5, values_recorded: true },
    { field: "answer_text", values_recorded: false },
  ], event_data: { fields: ["marks", "answer_text"], is_public: false, nested: { count: 0 }, _audit: { actor: { name: "internal envelope" } } },
};

test("transcript describes real changes and withheld content without exposing internal JSON", () => {
  const text = auditTranscript(event);
  assert.match(text, /Marks: 2 → 5/);
  assert.match(text, /Answer text: changed; contents not retained/);
  assert.match(text, /Performed by: Content administrator/);
  assert.match(text, /2026-11-15T12:00:00.000Z/);
  assert.doesNotMatch(text, /internal envelope|_audit|\{\s*"/);
});

test("facts preserve false, zero, nested metadata and privacy notices", () => {
  assert.deepEqual(auditFacts(event), [{ label: "Is public", value: "No" }, { label: "Nested / Count", value: "0" }]);
  assert.equal(auditValue("[REDACTED]"), "Private value withheld");
  assert.equal(auditValue(null), "Not set");
  assert.equal(auditValue("Line1\nLine2"), "Line1 Line2");
});

test("older, missing and invalid timestamps do not fabricate evidence", () => {
  const text = auditTranscript({ id: 1, action: "legacy.action", resource_type: "user" });
  assert.match(text, /Time not recorded/);
  assert.match(text, /Field comparison: not recorded/);
  assert.match(text, /Earlier record/);
  assert.equal(auditDate("invalid"), null);
  assert.equal(auditDate("2026-11-15T17:30:00+05:30").toISOString(), "2026-11-15T12:00:00.000Z");
});

test("download clearly identifies scope, applied filters and displayed-page limits", () => {
  const text = auditPageTranscript([event], { scope: "College A", first: 26, last: 50, total: 87, filters: { category: "content" } });
  assert.match(text, /Scope: College A/);
  assert.match(text, /26–50 of 87/);
  assert.match(text, /displayed page only/);
  assert.match(text, /Category: content/);
});
