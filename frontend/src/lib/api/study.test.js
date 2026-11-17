import test from "node:test";
import assert from "node:assert/strict";
import { createStudyApi } from "./study.js";

test("answer reveal calls the authenticated question-answer endpoint", async () => {
  let captured;
  const api = createStudyApi(async (path, options) => {
    captured = { path, options };
    return { question_id: 42, answer_text: null, solution_text: null, answer_verified: false, solution_verified: false };
  });
  const result = await api.revealAnswer(42);
  assert.equal(captured.path, "/questions/42/answer");
  assert.equal(captured.options, undefined);
  assert.equal(result.question_id, 42);
});

test("cohort-scoped syllabus and frequency requests carry the explicit academic scope", async () => {
  const paths = [];
  const api = createStudyApi(async (path) => {
    paths.push(path);
    return {};
  });
  await api.getSubjectSyllabus(12, 34);
  await api.getPyqFrequency(12, 3, 34);
  assert.deepEqual(paths, [
    "/subjects/12/syllabus?cohort_id=34",
    "/subjects/12/pyq-frequency?years=3&cohort_id=34",
  ]);
});


test("student subject options and selections use the semester-scoped endpoints", async () => {
  const calls = [];
  const api = createStudyApi(async (path, options) => {
    calls.push({ path, options });
    return { subjects: [], selected_count: 1 };
  });
  await api.getMySubjectOptions();
  await api.saveMySubjectSelection({ semester_offering_id: 7, version_subject_ids: [12] });
  assert.equal(calls[0].path, "/me/subject-options");
  assert.equal(calls[1].path, "/me/subject-enrollments");
  assert.equal(calls[1].options.method, "PUT");
  assert.deepEqual(JSON.parse(calls[1].options.body), { semester_offering_id: 7, version_subject_ids: [12] });
});
