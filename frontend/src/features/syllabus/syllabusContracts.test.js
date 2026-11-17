import { readSyllabusFeature } from "../../../scripts/source-contracts.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readSyllabusFeature();
const syllabusSource = source;

test("Syllabus Studio quiz action uses topic state declared in the active page component", () => {
  assert.ok(syllabusSource, "SyllabusPage component source should be present");
  assert.match(syllabusSource, /const currentTopicId = topicId \|\| routeTopicId \|\| "";/);
  assert.match(syllabusSource, /topic_id: syllabusView === "topic" \? currentTopicId \|\| null : null/);
  assert.match(syllabusSource, /\{syllabusView === "topic" && currentTopicId \? "Quiz this topic" : "Build a quiz"\}/);
  assert.doesNotMatch(syllabusSource, /\bselectedTopicId\s*(?:\?|\|\|)/);
});

test("Flashcards route loads the subject catalogue and syllabus topics", () => {
  const hookSource = readFileSync(
    new URL("../syllabus/useStudyWorkspace.js", import.meta.url),
    "utf8",
  );
  assert.match(hookSource, /"planner", "flashcards"\]\.includes\(page\)/);
  assert.match(hookSource, /"subjects", "papers", "planner", "flashcards"\]\.includes\(page\)/);
});
