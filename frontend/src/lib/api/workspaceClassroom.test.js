import assert from "node:assert/strict";
import test from "node:test";
import { createWorkspaceApi } from "./workspace.js";

function makeApi() {
  const calls = [];
  const api = async (path, options = {}) => {
    calls.push({ path, options });
    return { ok: true, path };
  };
  return { api, calls };
}

test("smart revision APIs keep review state user-scoped and send only a self-rating", async () => {
  const { api, calls } = makeApi();
  const workspace = createWorkspaceApi(api);
  await workspace.revision.dashboard({ limit: 25 });
  await workspace.revision.review(81, "good", "reviewed after a quiz");

  assert.equal(calls[0].path, "/revision?limit=25");
  assert.equal(calls[1].path, "/revision/81/review");
  assert.equal(calls[1].options.method, "POST");
  assert.deepEqual(JSON.parse(calls[1].options.body), { rating: "good", note: "reviewed after a quiz" });
});

test("classroom question picker includes the selected teaching scope and safely encodes search", async () => {
  const { api, calls } = makeApi();
  const workspace = createWorkspaceApi(api);
  await workspace.classroom.questions({ cohortId: 12, subjectId: 7, search: "matrix & determinant", limit: 120 });

  const url = new URL(calls[0].path, "https://acadbud.test");
  assert.equal(url.pathname, "/classroom/question-bank");
  assert.equal(url.searchParams.get("cohort_id"), "12");
  assert.equal(url.searchParams.get("subject_id"), "7");
  assert.equal(url.searchParams.get("search"), "matrix & determinant");
  assert.equal(url.searchParams.get("limit"), "120");
});

test("classroom creation and lifecycle APIs use distinct server-side transitions", async () => {
  const { api, calls } = makeApi();
  const workspace = createWorkspaceApi(api);
  const payload = {
    cohort_id: 12, subject_id: 7, title: "Unit test", question_ids: [4, 9],
    duration_minutes: 30, attempt_limit: 1, publish_immediately: false,
  };
  await workspace.classroom.create(payload);
  await workspace.classroom.update(21, { title: "Revised draft", question_ids: [4, 9] });
  await workspace.classroom.publish(21);
  await workspace.classroom.close(21);
  await workspace.classroom.start(21);
  await workspace.classroom.results(21);

  assert.equal(calls[0].path, "/classroom/assessments");
  assert.equal(calls[0].options.method, "POST");
  assert.deepEqual(JSON.parse(calls[0].options.body), payload);
  assert.equal(calls[1].path, "/classroom/assessments/21");
  assert.equal(calls[1].options.method, "PATCH");
  assert.equal(calls[2].path, "/classroom/assessments/21/publish");
  assert.equal(calls[3].path, "/classroom/assessments/21/close");
  assert.equal(calls[4].path, "/classroom/assessments/21/start");
  assert.equal(calls[5].path, "/classroom/assessments/21/results");
});
