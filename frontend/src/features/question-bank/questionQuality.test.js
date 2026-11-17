import assert from "node:assert/strict";
import test from "node:test";
import { getQuestionQualityWarnings, getQuestionQualityIssues, questionMatchesQualityFilter, summarizeQuestionQuality } from "./questionQuality.js";

test("quality checks catch incomplete official question metadata without exposing answers", () => {
  const warnings = getQuestionQualityWarnings({
    category: "pyq", question_type: "single_choice", question_text: "  ", topic_id: null,
    exam_year: null, exam_type: "", question_no: "", options: [{ key: "A" }, { key: "A" }],
    answer_verified: true, answer_text: "secret", solution_text: "secret solution", frequency_verified: true,
  });
  assert.ok(warnings.some((item) => item.includes("Question text is missing")));
  assert.ok(warnings.some((item) => item.includes("topic")));
  assert.ok(warnings.some((item) => item.includes("metadata is incomplete")));
  assert.ok(warnings.some((item) => item.includes("duplicates")));
  assert.ok(!warnings.some((item) => item.includes("secret")), "warnings do not include answer/solution contents");
});

test("quality checks detect malformed matrices and never require metadata that is legitimately optional", () => {
  const warnings = getQuestionQualityWarnings({
    category: "practice", question_type: "matrix", question_text: "Match these", topic_id: 8,
    matrix_data: [["A", "B"], ["1"]], frequency_verified: false,
  });
  assert.deepEqual(warnings, ["Matrix rows have inconsistent structure."]);
});

test("quality checks do not warn on a complete ordinary PYQ", () => {
  assert.deepEqual(getQuestionQualityWarnings({
    category: "pyq", question_type: "single_choice", question_text: "Which?", topic_id: 2,
    exam_year: 2025, exam_type: "end-sem", question_no: "Q1",
    options: [{ key: "A", is_correct: true }, { key: "B", is_correct: false }], answer_verified: true,
  }), []);
});


test("quality workspace classifies issues and counts affected records rather than raw warnings", () => {
  const questions = [
    { id: 1, category: "pyq", question_type: "single_choice", question_text: "", topic_id: null, exam_year: null, exam_type: "", question_no: "", options: [{ key: "A" }, { key: "A" }] },
    { id: 2, category: "practice", question_type: "descriptive", question_text: "A complete prompt", topic_id: 5 },
  ];
  const summary = summarizeQuestionQuality(questions);
  assert.equal(summary.totalRecords, 2);
  assert.equal(summary.recordsWithIssues, 1);
  assert.equal(summary.cleanRecords, 1);
  assert.ok(summary.totalIssues >= 4);
  assert.equal(summary.categoryRecords.metadata, 1);
  assert.equal(summary.categoryRecords.mapping, 1);
  assert.equal(questionMatchesQualityFilter(questions[0], "needs_review"), true);
  assert.equal(questionMatchesQualityFilter(questions[1], "needs_review"), false);
  assert.equal(questionMatchesQualityFilter(questions[0], "metadata"), true);
  assert.equal(questionMatchesQualityFilter(questions[1], "metadata"), false);
  assert.equal(getQuestionQualityIssues(questions[0]).some((issue) => issue.severity === "warning"), true);
});

test("quality workspace flags a matrix question without structured matrix data and missing canonical topic mappings only when known", () => {
  const matrixQuestion = { question_type: "matrix", question_text: "Match these", topic_id: 12 };
  assert.ok(getQuestionQualityWarnings(matrixQuestion).some((message) => message.includes("no structured matrix data")));
  assert.ok(getQuestionQualityWarnings({ question_text: "Text", topic_id: 12 }, { knownTopicIds: new Set(["2"]) }).some((message) => message.includes("missing from the successfully loaded canonical")));
  assert.ok(!getQuestionQualityWarnings({ question_text: "Text", topic_id: 12 }, { knownTopicIds: null }).some((message) => message.includes("missing from the successfully loaded canonical")));
});

test("duplicate checks only flag identical prompts with matching source identity in the loaded review set", () => {
  const base = {
    id: 1, category: "pyq", question_type: "descriptive", question_text: "Calculate the determinant of this matrix.",
    topic_id: 7, exam_year: 2025, exam_type: "end-sem", paper_code: "MATH-SEM5", question_no: "Q3",
  };
  const duplicate = { ...base, id: 2 };
  const samePromptDifferentPaper = { ...base, id: 3, exam_year: 2024, paper_code: "MATH-SEM4" };
  assert.ok(getQuestionQualityWarnings(base, { knownQuestions: [duplicate] }).some((message) => message.includes("Possible duplicate record")));
  assert.ok(!getQuestionQualityWarnings(base, { knownQuestions: [samePromptDifferentPaper] }).some((message) => message.includes("Possible duplicate record")));
  const missingPaperIdentity = { ...base, id: 4, paper_code: "", question_no: "" };
  const anotherMissingIdentity = { ...base, id: 5, paper_code: "", question_no: "" };
  assert.ok(!getQuestionQualityWarnings(missingPaperIdentity, { knownQuestions: [anotherMissingIdentity] }).some((message) => message.includes("Possible duplicate record")));
});


test("duplicate option keys are structure issues, not duplicate question records", () => {
  const question = {
    id: 11, category: "pyq", question_type: "single_choice", question_text: "Which value is the correct result?",
    topic_id: 2, exam_year: 2025, exam_type: "end-sem", question_no: "Q5",
    options: [{ key: "A", text: "one" }, { key: "A", text: "two" }],
  };
  const issues = getQuestionQualityIssues(question);
  assert.ok(issues.some((issue) => issue.category === "structure" && issue.message.includes("Option keys contain duplicates")));
  assert.ok(!issues.some((issue) => issue.category === "duplicates"));
});
