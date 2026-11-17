import assert from "node:assert/strict";
import test from "node:test";
import { createWorkspaceApi } from "./workspace.js";

test("personal deadline edits and deletions use the existing protected REST contract", async () => {
  const requests = [];
  const api = async (path, options = {}) => {
    requests.push({ path, options });
    return { ok: true };
  };
  const workspaceApi = createWorkspaceApi(api);
  const patch = {
    title: "Review discrete mathematics",
    type: "assignment",
    due_date: "2026-10-25",
    subject_id: null,
    notes: "Bring problem set 4",
  };

  await workspaceApi.deadlines.update(42, patch);
  await workspaceApi.deadlines.remove(42);

  assert.deepEqual(requests, [
    {
      path: "/deadlines/42",
      options: { method: "PATCH", body: JSON.stringify(patch) },
    },
    {
      path: "/deadlines/42",
      options: { method: "DELETE" },
    },
  ]);
});


test("notifications support explicit offset pagination while preserving the default page size", async () => {
  const requests = [];
  const api = async (path, options = {}) => { requests.push({ path, options }); return []; };
  const workspaceApi = createWorkspaceApi(api);

  await workspaceApi.notifications.list();
  await workspaceApi.notifications.list({ limit: 50, offset: 50 });

  assert.deepEqual(requests.map((request) => request.path), [
    "/notifications?limit=50&offset=0",
    "/notifications?limit=50&offset=50",
  ]);
});

test("practice attempt API records a student submission without a client score", async () => {
  let captured;
  const api = createWorkspaceApi(async (path, options = {}) => {
    captured = { path, options };
    return { id: 9, question_id: 42, outcome: "correct", answer_was_verified: true };
  });
  const result = await api.practiceAttempts.record({ question_id: 42, selected_option_keys: ["B"] });
  assert.equal(captured.path, "/practice-attempts");
  assert.equal(captured.options.method, "POST");
  assert.deepEqual(JSON.parse(captured.options.body), { question_id: 42, selected_option_keys: ["B"] });
  assert.equal(result.outcome, "correct");
  assert.equal("correct" in JSON.parse(captured.options.body), false);
});

test("practice history API encodes scope, pagination and outcome filters", async () => {
  const captured = [];
  const api = createWorkspaceApi(async (path) => { captured.push(path); return { items: [], total: 0 }; });
  await api.practiceAttempts.list({ limit: 20, offset: 40, subjectId: 7, topicId: 12, category: "pyq", outcome: "needs_review" });
  await api.practiceAttempts.summary({ days: 14 });
  assert.equal(captured[0], "/practice-attempts?limit=20&offset=40&subject_id=7&topic_id=12&category=pyq&outcome=needs_review");
  assert.equal(captured[1], "/practice-attempts/summary?days=14");
});

test("flashcard updates and reviews use the owner-scoped API contract", async () => {
  const requests = [];
  const workspaceApi = createWorkspaceApi(async (path, options = {}) => {
    requests.push({ path, options });
    return { ok: true };
  });

  await workspaceApi.flashcards.update(17, { front: "New prompt", back: "New answer" });
  await workspaceApi.flashcards.review(17, "got_it", "96fcab44-19b8-4aeb-82a7-f3e2547fe1f7");

  assert.deepEqual(requests, [
    {
      path: "/flashcards/17",
      options: { method: "PATCH", body: JSON.stringify({ front: "New prompt", back: "New answer" }) },
    },
    {
      path: "/flashcards/17/review",
      options: {
        method: "POST",
        body: JSON.stringify({ rating: "got_it", request_id: "96fcab44-19b8-4aeb-82a7-f3e2547fe1f7" }),
      },
    },
  ]);
});
