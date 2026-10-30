import assert from "node:assert/strict";
import test from "node:test";
import { filterAndSortQuestions, getQuestionYears } from "./questionOrdering.js";

const questions = [
  { id: "old-q2", exam_year: 2023, paper_code: "CS-1", question_no: "Q2", question_text: "Graph traversal" },
  { id: "new-q10", exam_year: 2025, paper_code: "CS-2", question_no: "Q10", question_text: "Binary search" },
  { id: "new-q2", exam_year: 2025, paper_code: "CS-2", question_no: "Q2", question_text: "Tree traversal" },
  { id: "unknown-year", exam_year: null, paper_code: "CS-0", question_no: "Q1", question_text: "No year supplied" },
];
const ids = (items) => items.map((item) => item.id);

test("question years omit absent and blank years", () => {
  assert.deepEqual(getQuestionYears([...questions, { id: 5, exam_year: "" }]), ["2025", "2023"]);
});

test("questions sort newest-first by year and keep missing years last", () => {
  assert.deepEqual(ids(filterAndSortQuestions(questions)), ["new-q2", "new-q10", "old-q2", "unknown-year"]);
});

test("questions can sort oldest-first without promoting unknown years", () => {
  assert.deepEqual(ids(filterAndSortQuestions(questions, { order: "oldest" })), ["old-q2", "new-q2", "new-q10", "unknown-year"]);
});

test("paper order sorts paper labels and question numbers numerically", () => {
  assert.deepEqual(ids(filterAndSortQuestions(questions, { order: "paper" })), ["unknown-year", "old-q2", "new-q2", "new-q10"]);
});

test("filters combine year and case-insensitive query", () => {
  assert.deepEqual(ids(filterAndSortQuestions(questions, { year: "2025", query: "TREE" })), ["new-q2"]);
});

test("imported order remains stable after filtering", () => {
  assert.deepEqual(ids(filterAndSortQuestions(questions, { order: "imported", query: "traversal" })), ["old-q2", "new-q2"]);
});

test("malformed year values are excluded from year filters and sort as unknown", () => {
  const malformed = { id: "malformed-year", exam_year: "not-a-year", paper_code: "CS-9", question_no: "Q9", question_text: "Malformed metadata" };
  assert.deepEqual(getQuestionYears([...questions, malformed]), ["2025", "2023"]);
  assert.deepEqual(ids(filterAndSortQuestions([...questions, malformed])), ["new-q2", "new-q10", "old-q2", "unknown-year", "malformed-year"]);
});

test("equivalent numeric year formats filter consistently while fractional years stay unknown", () => {
  const equivalent = { id: "equivalent-year", exam_year: "2025.0", paper_code: "CS-3", question_no: "Q1", question_text: "Metadata format variation" };
  const fractional = { id: "fractional-year", exam_year: "2025.5", paper_code: "CS-8", question_no: "Q1", question_text: "Malformed year" };
  const pool = [...questions, equivalent, fractional];
  assert.deepEqual(getQuestionYears(pool), ["2025", "2023"]);
  assert.deepEqual(ids(filterAndSortQuestions(pool, { year: "2025" })), ["new-q2", "new-q10", "equivalent-year"]);
});
