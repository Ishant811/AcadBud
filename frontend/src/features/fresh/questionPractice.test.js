import assert from "node:assert/strict";
import test from "node:test";
import {
  gradePracticeAttempt,
  isChoiceQuestion,
  isMultiChoiceQuestion,
  optionKeyForQuestion,
} from "./questionPractice.js";

test("practice mode uses the question's canonical option keys", () => {
  assert.equal(optionKeyForQuestion({ key: "B", text: "Option" }, 0), "B");
  assert.equal(optionKeyForQuestion("Option", 2), "C");
  assert.equal(isChoiceQuestion({ question_type: "single_choice" }), true);
  assert.equal(isMultiChoiceQuestion({ question_type: "multiple_choice" }), true);
  assert.equal(isChoiceQuestion({ question_type: "descriptive" }), false);
});

test("practice mode grades a single choice only against a verified answer key", () => {
  const question = { question_type: "single_choice" };
  assert.equal(gradePracticeAttempt(question, { answer_verified: true, correct_option_keys: ["B"] }, ["b"]).status, "correct");
  assert.equal(gradePracticeAttempt(question, { answer_verified: true, correct_option_keys: ["B"] }, ["A"]).status, "incorrect");
  assert.equal(gradePracticeAttempt(question, { answer_verified: false, correct_option_keys: ["B"] }, ["B"]).status, "unverified");
  assert.equal(gradePracticeAttempt(question, { answer_verified: true, correct_option_keys: ["B"] }, []).status, "unanswered");
});

test("practice mode requires the exact verified set for multiple choice", () => {
  const question = { question_type: "multiple_choice" };
  const answer = { answer_verified: true, correct_option_keys: ["A", "C"] };
  assert.equal(gradePracticeAttempt(question, answer, ["C", "A", "a"]).status, "correct");
  assert.equal(gradePracticeAttempt(question, answer, ["A"]).status, "incorrect");
  assert.deepEqual(gradePracticeAttempt(question, answer, ["C", "A"]).correctKeys, ["A", "C"]);
});

test("written answers are comparison-only and never auto-graded", () => {
  const question = { question_type: "descriptive" };
  assert.equal(gradePracticeAttempt(question, { answer_verified: true, answer_text: "x" }, []).status, "compare");
  assert.equal(gradePracticeAttempt(question, { answer_verified: false }, []).status, "unverified");
});

test("practice summary distinguishes verified results, comparison-only work, and unchecked drafts", async () => {
  const { summarizePracticeSet } = await import("./questionPractice.js");
  const questions = [
    { id: 1, question_type: "single_choice", options: [{ key: "A" }, { key: "B" }] },
    { id: 2, question_type: "single_choice", options: [{ key: "A" }, { key: "B" }] },
    { id: 3, question_type: "descriptive" },
    { id: 4, question_type: "single_choice", options: [{ key: "A" }] },
  ];
  const summary = summarizePracticeSet(
    questions,
    { 1: true, 2: true, 3: true },
    { 1: { answer_verified: true, correct_option_keys: ["A"] }, 2: { answer_verified: true, correct_option_keys: ["B"] }, 3: { answer_verified: true, answer_text: "reference" } },
    { 1: ["A"], 2: ["A"] },
    { 3: "my working", 4: "unfinished" },
  );
  assert.deepEqual(summary, { total: 4, attempted: 4, checked: 3, correct: 1, incorrect: 1, needsReview: 1, notChecked: 1 });
});


test("practice summary treats inconsistent option-bearing records as comparison-only", async () => {
  const { summarizePracticeSet } = await import("./questionPractice.js");
  const summary = summarizePracticeSet(
    [{ id: "odd-record", question_type: "descriptive", options: [{ key: "A" }] }],
    { "odd-record": true },
    { "odd-record": { answer_verified: true, correct_option_keys: ["A"] } },
    { "odd-record": ["A"] },
    {},
  );
  assert.equal(summary.correct, 0, "an inconsistent question_type must not be auto-graded");
  assert.equal(summary.needsReview, 1);
});

test("persistent results are summarized from server outcomes without client-side regrading", async () => {
  const { summarizePracticeSet } = await import("./questionPractice.js");
  const summary = summarizePracticeSet(
    [{ id: 21, question_type: "single_choice", options: [{ key: "A" }, { key: "B" }] }, { id: 22, question_type: "descriptive" }],
    {}, {}, {}, {},
    { 21: { outcome: "correct", attempt_count: 3 }, 22: { outcome: "needs_review", attempt_count: 2 } },
  );
  assert.deepEqual(summary, { total: 2, attempted: 2, checked: 2, correct: 1, incorrect: 0, needsReview: 1, notChecked: 0 });
});
