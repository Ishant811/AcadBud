import assert from "node:assert/strict";
import test from "node:test";
import { createWorkspaceActions } from "./workspaceActions.js";

function createActions({ bookmarks = [], calls = [], notices = [] } = {}) {
  const deps = {
    aiContent: "",
    aiTask: "explain",
    workspaceApi: {
      bookmarks: {
        add: async (questionId) => { calls.push(["add", questionId]); },
        remove: async (bookmarkId) => { calls.push(["remove", bookmarkId]); },
      },
    },
    authApi: {},
    bookmarks,
    consent: false,
    context: {},
    loadAnnouncements: async () => {},
    loadBookmarks: async () => { calls.push(["reload"]); },
    loadDeadlines: async () => {},
    loadImports: async () => {},
    loadNotifications: async () => {},
    loadPendingProposals: async () => {},
    loadPlan: async () => {},
    loadProgress: async () => {},
    setAiResult: () => {},
    setBusy: () => {},
    setConsent: () => {},
    setError: () => {},
    setNotice: (message) => notices.push(message),
    setToken: () => {},
  };
  return createWorkspaceActions(deps);
}

test("saving a question reports success and returns a mutation result", async () => {
  const calls = [];
  const notices = [];
  const actions = createActions({ calls, notices });
  assert.equal(await actions.toggleBookmark({ id: 27 }), true);
  assert.deepEqual(calls, [["add", 27], ["reload"]]);
  assert.deepEqual(notices, ["Saved to your revision queue."]);
});

test("removing a saved question reports the corresponding success feedback", async () => {
  const calls = [];
  const notices = [];
  const actions = createActions({ bookmarks: [{ id: 4, question_id: 27 }], calls, notices });
  assert.equal(await actions.toggleBookmark({ id: 27 }), true);
  assert.deepEqual(calls, [["remove", 4], ["reload"]]);
  assert.deepEqual(notices, ["Removed from your revision queue."]);
});

test("Study Companion submits attached context and user instructions together, then stores source provenance separately", async () => {
  const calls = [];
  const results = [];
  const resultContexts = [];
  const notices = [];
  const errors = [];
  const actions = createWorkspaceActions({
    aiContent: "Explain the approach without giving an unverified answer.",
    aiTask: "explain",
    aiContext: {
      kind: "question", title: "Question 4", sourcePage: "Question Lab", subtitle: "Mathematics · Algebra",
      material: "Question prompt: Solve x² = 4.\nOptions: A. 2\nB. -2. No answer key or solution is included.",
      returnTo: { page: "papers", query: { subject_id: 2, topic_id: 7 } },
    },
    workspaceApi: { ai: { runTask: async (body) => { calls.push(body); return { task: body.task, result: "Study explanation", model: "test", cached: false }; } } },
    authApi: {}, bookmarks: [], consent: false, context: {},
    loadAnnouncements: async () => {}, loadBookmarks: async () => {}, loadDeadlines: async () => {}, loadImports: async () => {},
    loadNotifications: async () => {}, loadPendingProposals: async () => {}, loadPlan: async () => {}, loadProgress: async () => {},
    setAiResult: (result) => results.push(result), setAiResultContext: (source) => resultContexts.push(source),
    setBusy: () => {}, setConsent: () => {}, setError: (message) => errors.push(message), setNotice: (message) => notices.push(message), setToken: () => {},
  });
  assert.equal(await actions.askAI({ preventDefault() {} }), true);
  assert.equal(calls.length, 1);
  assert.match(calls[0].content, /Source material from Question Lab/);
  assert.match(calls[0].content, /Question prompt: Solve x² = 4/);
  assert.match(calls[0].content, /Student request:\nExplain the approach/);
  assert.equal(results.find((result) => result?.result)?.result, "Study explanation");
  const resultContext = resultContexts.find((source) => source?.title);
  assert.deepEqual(resultContext, {
    kind: "question", title: "Question 4", sourcePage: "Question Lab", subtitle: "Mathematics · Algebra",
    returnTo: { page: "papers", query: { subject_id: 2, topic_id: 7 } },
  });
  assert.equal(Object.hasOwn(resultContext, "material"), false);
  assert.deepEqual(errors, [""]);
  assert.deepEqual(notices, ["AI response ready."]);
});

test("Study Companion blocks contextual prompts exceeding the server limit before making a request", async () => {
  let callCount = 0;
  const errors = [];
  const actions = createWorkspaceActions({
    aiContent: "Explain this.", aiTask: "explain", aiContext: { sourcePage: "Question Lab", material: "x".repeat(12000) },
    workspaceApi: { ai: { runTask: async () => { callCount += 1; return {}; } } },
    authApi: {}, bookmarks: [], consent: false, context: {},
    loadAnnouncements: async () => {}, loadBookmarks: async () => {}, loadDeadlines: async () => {}, loadImports: async () => {},
    loadNotifications: async () => {}, loadPendingProposals: async () => {}, loadPlan: async () => {}, loadProgress: async () => {},
    setAiResult: () => {}, setAiResultContext: () => {}, setBusy: () => {}, setConsent: () => {},
    setError: (message) => errors.push(message), setNotice: () => {}, setToken: () => {},
  });
  assert.equal(await actions.askAI({ preventDefault() {} }), false);
  assert.equal(callCount, 0);
  assert.match(errors[0], /exceeding the 12,000-character AI limit/);
});
