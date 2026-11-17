import { readActiveStyles } from "../../../scripts/source-contracts.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("classroom assessment UI has explicit student and assigned-faculty flows", async () => {
  const source = (await Promise.all(["ClassroomPage", "StudentAssessments", "FacultyAssessments"].map(name => read(`./${name}.jsx`)))).join("\n");
  assert.match(source, /studentAssessments\(\)/);
  assert.match(source, /facultyAssessments\(\)/);
  assert.match(source, /question_ids: selectedIds/);
  assert.match(source, /assessment\.status === "draft"/);
  assert.match(source, /assessment\.status === "published"/);
  assert.match(source, /api\.results\(assessment\.id\)/);
  assert.match(source, /\["submitted", "timed_out"\]\.includes\(latest\.status\)/);
  assert.match(source, /navigate\(`\/quiz-lab\/\$\{encodeURIComponent\(attemptId\)\}`\)/);
  assert.match(source, /context\?\.faculty_assignments/);
});

test("classroom styling has small-screen layout and reduced-motion handling", async () => {
  const css = await readActiveStyles();
  assert.match(css, /@media \(max-width: 760px\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /fresh-classroom-question-list/);
  assert.match(css, /fresh-classroom-results-table-wrap/);
});
