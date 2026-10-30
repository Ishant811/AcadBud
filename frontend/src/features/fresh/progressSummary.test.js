import assert from "node:assert/strict";
import test from "node:test";
import { summarizeSubjectProgress } from "./progressSummary.js";

test("progress snapshot summarizes only complete subject totals", () => {
  assert.deepEqual(summarizeSubjectProgress([
    { total: 4, done: 4 },
    { total: 5, done: 2 },
    { total: 3, done: 0 },
  ]), {
    status: "known", totalTopics: 12, completedTopics: 6, remainingTopics: 6,
    percent: 50, completeSubjects: 1, inProgressSubjects: 1, notStartedSubjects: 1, measuredSubjects: 3,
  });
});

test("progress snapshot never turns unavailable or inconsistent data into zero", () => {
  assert.equal(summarizeSubjectProgress([{ total: null, done: null }]).status, "unavailable");
  assert.equal(summarizeSubjectProgress([{ total: 4, done: 5 }]).status, "unavailable");
  assert.equal(summarizeSubjectProgress([], { available: false }).totalTopics, null);
  assert.equal(summarizeSubjectProgress([]).status, "empty");
  assert.equal(summarizeSubjectProgress([{ total: 0, done: 0 }]).percent, null);
});
