import test from "node:test";
import assert from "node:assert/strict";
import { getCohortOptions } from "./cohortOptions.js";

test("student discovery cohort remains available even before class membership approval", () => {
  const options = getCohortOptions({
    classes: [],
    faculty_assignments: [],
    student_selection: { cohort_id: 12, college_name: "North College", branch: "CSE", admission_year: 2026 },
  });
  assert.equal(options.length, 1);
  assert.equal(options[0].cohort_id, 12);
  assert.equal(options[0].is_discovery_selection, true);
});

test("saved student discovery scope is retained alongside another active academic scope", () => {
  const options = getCohortOptions({
    classes: [{ cohort_id: 4, college_name: "Old College", branch: "ECE", admission_year: 2025 }],
    student_selection: { cohort_id: 12, college_name: "North College", branch: "CSE", admission_year: 2026 },
  });
  assert.deepEqual(options.map((item) => item.cohort_id), [4, 12]);
  assert.equal(options[1].is_discovery_selection, true);
});

test("a discovery scope matching an active membership is not duplicated", () => {
  const options = getCohortOptions({
    classes: [{ cohort_id: 12, college_name: "North College", branch: "CSE", admission_year: 2026 }],
    student_selection: { cohort_id: 12, college_name: "North College", branch: "CSE", admission_year: 2026 },
  });
  assert.equal(options.length, 1);
  assert.equal(options[0].is_discovery_selection, undefined);
});
