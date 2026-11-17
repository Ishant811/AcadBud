import assert from "node:assert/strict";
import test from "node:test";
import { filterSavedQuestions } from "./revisionLibrary.js";

const items = [
  {
    id: 1,
    question_text: "Matrices",
    subject_name: "Maths",
    topic_name: "Algebra",
    attempt_count: 0,
    created_at: "2026-11-12",
  },
  {
    id: 2,
    question_text: "Vectors",
    subject_name: "Physics",
    topic_name: "Motion",
    attempt_count: 2,
    last_attempt_outcome: "incorrect",
    paper_code: "PHY-SET-A",
    created_at: "2026-11-13",
  },
  {
    id: 3,
    question_text: "Limits",
    subject_name: "Maths",
    topic_name: "Calculus",
    attempt_count: 1,
    last_attempt_outcome: "correct",
    created_at: "2026-11-14",
  },
  {
    id: 4,
    question_text: "Written response",
    subject_name: "Physics",
    attempt_count: 1,
    last_attempt_outcome: "unverified",
    created_at: "2026-11-15",
  },
];
const ids = (values) => values.map((item) => item.id);

test("saved-library filters distinguish never attempted, review-only and verified outcomes", () => {
  assert.deepEqual(
    ids(filterSavedQuestions(items, { attemptFilter: "never" })),
    [1],
  );
  assert.deepEqual(
    ids(filterSavedQuestions(items, { attemptFilter: "review" })),
    [4, 2],
  );
  assert.deepEqual(
    ids(filterSavedQuestions(items, { attemptFilter: "correct" })),
    [3],
  );
});

test("saved-library search and subject constraints combine without changing source order", () => {
  assert.deepEqual(
    ids(
      filterSavedQuestions(items, { query: " phy-set-a ", subject: "Physics" }),
    ),
    [2],
  );
  assert.deepEqual(
    ids(filterSavedQuestions(items, { query: "phy-set-a", subject: "Maths" })),
    [],
  );
  assert.deepEqual(ids(filterSavedQuestions(items)), [4, 3, 2, 1]);
  assert.deepEqual(ids(items), [1, 2, 3, 4]);
});

test("saved-library ordering supports subject/topic and incomplete metadata", () => {
  assert.deepEqual(
    ids(filterSavedQuestions(items, { sort: "subject" })),
    [1, 3, 2, 4],
  );
  assert.deepEqual(
    ids(filterSavedQuestions(items, { sort: "topic" })),
    [4, 1, 3, 2],
  );
  assert.deepEqual(
    filterSavedQuestions([{ id: 9 }], { query: "no match" }),
    [],
  );
});
