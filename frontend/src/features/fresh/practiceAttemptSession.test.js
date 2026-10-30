import assert from "node:assert/strict";
import test from "node:test";
import { clearPracticeAttempts, practiceAttemptStorageKey, readPracticeAttempts, writePracticeAttempts } from "./practiceAttemptSession.js";

function makeStorage() {
  const values = new Map();
  return { values, getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: (key) => values.delete(key) };
}

test("practice attempt persistence is scoped to a user, subject, topic and question collection", () => {
  const first = practiceAttemptStorageKey({ userId: "user-1", subjectId: 3, topicId: 8, category: "pyq" });
  const second = practiceAttemptStorageKey({ userId: "user-2", subjectId: 3, topicId: 8, category: "pyq" });
  const third = practiceAttemptStorageKey({ userId: "user-1", subjectId: 3, topicId: 8, category: "practice" });
  assert.ok(first);
  assert.notEqual(first, second);
  assert.notEqual(first, third);
  assert.equal(practiceAttemptStorageKey({ userId: "user-1", subjectId: 3, topicId: null }), "");
});

test("only unfinished user attempts are saved and recovered from tab storage", () => {
  const storage = makeStorage();
  const key = practiceAttemptStorageKey({ userId: "u1", subjectId: 3, topicId: 8 });
  assert.equal(writePracticeAttempts(key, { q1: ["A", "B", "A"] }, { q2: "My approach" }, storage), true);
  assert.deepEqual(readPracticeAttempts(key, storage), { selections: { q1: ["A", "B"] }, drafts: { q2: "My approach" } });
  const raw = storage.getItem(key);
  assert.doesNotMatch(raw, /answer_text|solution_text|correct_option_keys|answer_verified/);
  assert.equal(clearPracticeAttempts(key, storage), true);
  assert.deepEqual(readPracticeAttempts(key, storage), { selections: {}, drafts: {} });
});

test("malformed attempt snapshots are ignored and draft storage is bounded", () => {
  const storage = makeStorage();
  const key = practiceAttemptStorageKey({ userId: "u1", subjectId: 3, topicId: 8 });
  storage.setItem(key, "not json");
  assert.deepEqual(readPracticeAttempts(key, storage), { selections: {}, drafts: {} });
  writePracticeAttempts(key, {}, { q1: "x".repeat(9000) }, storage);
  assert.equal(readPracticeAttempts(key, storage).drafts.q1.length, 8000);
});
