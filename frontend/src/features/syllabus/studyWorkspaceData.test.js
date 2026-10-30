import test from "node:test";
import assert from "node:assert/strict";
import { loadStudyCatalogue, shouldFallBackToPublicCatalogue } from "./studyWorkspaceData.js";

test("selected cohort syllabus is the primary catalogue source", async () => {
  const calls = [];
  const cohortSyllabus = { cohort_id: 8, subjects: [{ id: 12, code: "MATH101" }] };
  const result = await loadStudyCatalogue({
    activeCohortId: "8",
    studyApi: {
      getCohortSyllabus: async (id) => { calls.push(["cohort", id]); return cohortSyllabus; },
      listSubjects: async () => { calls.push(["global"]); return []; },
    },
  });
  assert.deepEqual(calls, [["cohort", "8"]]);
  assert.deepEqual(result.subjects, cohortSyllabus.subjects);
  assert.equal(result.versionedSyllabus, cohortSyllabus);
  assert.equal(result.syllabusMessage, "");
});

test("only a known missing cohort syllabus falls back to the public catalogue", async () => {
  const calls = [];
  const result = await loadStudyCatalogue({
    activeCohortId: "8",
    studyApi: {
      getCohortSyllabus: async () => { calls.push("cohort"); throw new Error("No syllabus version is selected for this cohort"); },
      listSubjects: async () => { calls.push("global"); return [{ id: 2, code: "PHY101" }]; },
    },
  });
  assert.deepEqual(calls, ["cohort", "global"]);
  assert.equal(result.subjects[0].id, 2);
  assert.equal(result.versionedSyllabus, null);
  assert.match(result.syllabusMessage, /standard subject catalogue/);
});

test("unexpected selected-cohort failures are surfaced instead of silently falling back", async () => {
  const calls = [];
  await assert.rejects(
    loadStudyCatalogue({
      activeCohortId: "8",
      studyApi: {
        getCohortSyllabus: async () => { calls.push("cohort"); throw new Error("Database connection failed"); },
        listSubjects: async () => { calls.push("global"); return []; },
      },
    }),
    /Database connection failed/,
  );
  assert.deepEqual(calls, ["cohort"]);
});

test("a missing syllabus fallback is restricted to expected no-selection errors", () => {
  assert.equal(shouldFallBackToPublicCatalogue(new Error("Syllabus not found")), true);
  assert.equal(shouldFallBackToPublicCatalogue(new Error("cohort_id is required")), true);
  assert.equal(shouldFallBackToPublicCatalogue(new Error("Not authorized for this cohort")), false);
});

test("public catalogue remains the only source when no cohort is selected", async () => {
  const calls = [];
  const result = await loadStudyCatalogue({
    activeCohortId: "",
    studyApi: {
      getCohortSyllabus: async () => { calls.push("cohort"); return null; },
      listSubjects: async () => { calls.push("global"); return [{ id: 3 }]; },
    },
  });
  assert.deepEqual(calls, ["global"]);
  assert.deepEqual(result.subjects, [{ id: 3 }]);
  assert.equal(result.versionedSyllabus, null);
});
