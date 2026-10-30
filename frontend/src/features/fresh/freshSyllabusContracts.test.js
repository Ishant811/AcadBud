import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./FreshWorkspacePages.jsx", import.meta.url), "utf8");
const start = source.indexOf("function FreshSyllabus({ w }) {");
const end = source.indexOf("\nfunction FreshPYQs({ w })", start);
const syllabusSource = start >= 0 && end > start ? source.slice(start, end) : "";

test("Syllabus Studio quiz action uses topic state declared in the active page component", () => {
  assert.ok(syllabusSource, "FreshSyllabus component source should be present");
  assert.match(syllabusSource, /const currentTopicId = topicId \|\| routeTopicId \|\| "";/);
  assert.match(syllabusSource, /topic_id: currentTopicId \|\| null/);
  assert.match(syllabusSource, /\{currentTopicId \? "Quiz this topic" : "Build a quiz"\}/);
  assert.doesNotMatch(syllabusSource, /\bselectedTopicId\s*(?:\?|\|\|)/);
});
