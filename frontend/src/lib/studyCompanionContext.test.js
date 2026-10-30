import assert from "node:assert/strict";
import test from "node:test";
import {
  STUDY_REQUEST_MAX_LENGTH,
  composeStudyRequest,
  createQuestionStudyContext,
  createTopicStudyContext,
  getStudyRequestLength,
  snapshotStudyContext,
} from "./studyCompanionContext.js";

test("topic context preserves the source route and distinguishes official metadata from explanation", () => {
  const context = createTopicStudyContext({
    subject: { id: 12, name: "Mathematics" },
    unitTitle: "Linear Algebra",
    topic: { id: 31, name: "Eigenvalues", code: "MA-3.2", description: "Eigenvalues and eigenvectors" },
  });
  assert.equal(context.kind, "topic");
  assert.match(context.material, /Source: AcadBud Syllabus Studio/);
  assert.match(context.material, /Official summary: Eigenvalues and eigenvectors/);
  assert.deepEqual(context.returnTo, { page: "subjects", query: { subject_id: 12, topic_id: 31 } });
});

test("question context includes prompt and choices but never answer keys or solutions", () => {
  const context = createQuestionStudyContext({
    sourcePage: "Revision Queue",
    returnPage: "bookmarks",
    question: {
      id: 9, topic_id: 3, question_no: "Q4", question_text: "Solve x^2 = 4", question_type: "single_choice",
      options: [{ key: "A", text: "2", is_correct: true }, { key: "B", text: "-2", is_correct: false }],
      answer_text: "secret answer", solution_text: "secret solution", correct_option_keys: ["A"],
    },
    subjectName: "Mathematics", topicName: "Quadratics",
  });
  assert.match(context.material, /Solve x\^2 = 4/);
  assert.match(context.material, /A\. 2/);
  assert.doesNotMatch(context.material, /secret answer|secret solution|correct_option_keys|correctness.*true/i);
  assert.deepEqual(context.returnTo, { page: "bookmarks", query: {} });
});

test("composeStudyRequest preserves manual requests and counts attached source text against the API limit", () => {
  assert.equal(composeStudyRequest(null, "Explain matrices"), "Explain matrices");
  const context = { sourcePage: "Question Lab", material: "Question: Which?" };
  const content = composeStudyRequest(context, "Explain the method");
  assert.match(content, /Question: Which\?/);
  assert.match(content, /Student request:\nExplain the method/);
  assert.equal(getStudyRequestLength(context, "Explain the method"), content.length);
  assert.throws(() => composeStudyRequest({ material: "x".repeat(STUDY_REQUEST_MAX_LENGTH) }, "Explain"), /exceeding the 12,000-character AI limit/);
});

test("result context snapshot keeps provenance and return destination without copying source material", () => {
  const snapshot = snapshotStudyContext({
    kind: "question", title: "Q8", sourcePage: "Question Lab", subtitle: "Math · Algebra",
    material: "large source content", returnTo: { page: "papers", query: { subject_id: 2, topic_id: 5 } },
  });
  assert.deepEqual(snapshot, { kind: "question", title: "Q8", sourcePage: "Question Lab", subtitle: "Math · Algebra", returnTo: { page: "papers", query: { subject_id: 2, topic_id: 5 } } });
  assert.equal(Object.hasOwn(snapshot, "material"), false);
});
