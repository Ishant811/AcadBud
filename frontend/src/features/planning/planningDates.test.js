import assert from "node:assert/strict";
import test from "node:test";
import { dateLabel, daysAway, dueMeta } from "./planningDates.js";

test("planning dates compare calendar days across month and year boundaries", () => {
  const now = new Date(2026, 11, 31, 23, 59);
  assert.equal(daysAway("2027-01-01", now), 1);
  assert.equal(daysAway("2026-12-31", now), 0);
  assert.equal(daysAway("2026-12-30", now), -1);
  assert.equal(
    now.getHours(),
    23,
    "Comparisons must not mutate the caller's date",
  );
});

test("planning dates retain date-only labels without converting through UTC", () => {
  const value = "2027-01-01";
  const options = { day: "numeric", month: "long", year: "numeric" };
  assert.equal(
    dateLabel(value, options),
    new Date(2027, 0, 1, 12).toLocaleDateString("en-IN", options),
  );
  assert.equal(daysAway(`${value}T00:00:00Z`, new Date(2027, 0, 1, 1)), 0);
});

test("missing and malformed planning dates remain unknown", () => {
  for (const value of [null, "", "bad-date"]) {
    assert.equal(daysAway(value), null);
    assert.deepEqual(dueMeta({ due_date: value }), {
      label: "No date",
      tone: "neutral",
    });
  }
  assert.equal(dateLabel(null), "Date not set");
  assert.equal(dateLabel("bad-date"), "bad-date");
});

test("deadline urgency preserves completed, overdue, today and upcoming states", () => {
  const now = new Date(2026, 10, 16, 23);
  const meta = (due_date, done = false) => dueMeta({ due_date, done }, now);
  assert.deepEqual(meta("2026-11-14"), { label: "2d overdue", tone: "urgent" });
  assert.deepEqual(meta("2026-11-16"), { label: "Due today", tone: "urgent" });
  assert.deepEqual(meta("2026-11-17"), { label: "Tomorrow", tone: "soon" });
  assert.deepEqual(meta("2026-11-23"), { label: "In 7 days", tone: "soon" });
  assert.equal(meta("2026-11-24").tone, "neutral");
  assert.deepEqual(meta(null, true), { label: "Completed", tone: "done" });
});
