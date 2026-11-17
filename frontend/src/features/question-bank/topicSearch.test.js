import assert from "node:assert/strict";
import test from "node:test";
import { filterCanonicalTopics } from "./topicSearch.js";

const topics = [
  { id: 1, name: "Interference", code: "PHY101-U1-T1", unit: "Wave Optics", subjectCode: "PHY101", subjectName: "Physics", subjectId: 10 },
  { id: 2, name: "Diffraction", code: "PHY101-U1-T2", unit: "Wave Optics", subjectCode: "PHY101", subjectName: "Physics", subjectId: 10 },
  { id: 3, name: "Coulomb's Law", code: "PHY102-U2-T1", unit: "Electrostatics", subjectCode: "PHY102", subjectName: "Physics II", subjectId: 11 },
];

test("canonical topic search matches topic name, code, unit, subject code and subject name case-insensitively", () => {
  assert.deepEqual(filterCanonicalTopics(topics, "interfer").map((topic) => topic.id), [1]);
  assert.deepEqual(filterCanonicalTopics(topics, "phy101-u1-t2").map((topic) => topic.id), [2]);
  assert.deepEqual(filterCanonicalTopics(topics, "wave optics").map((topic) => topic.id), [1, 2]);
  assert.deepEqual(filterCanonicalTopics(topics, "physics ii").map((topic) => topic.id), [3]);
});

test("canonical topic search respects an explicitly selected subject and returns all topics for a blank query", () => {
  assert.deepEqual(filterCanonicalTopics(topics, "", 10).map((topic) => topic.id), [1, 2]);
  assert.deepEqual(filterCanonicalTopics(topics, "law", 10), []);
  assert.deepEqual(filterCanonicalTopics(topics, "   ").map((topic) => topic.id), [1, 2, 3]);
});

test("canonical topic search safely treats a missing topic catalogue as empty", () => {
  assert.deepEqual(filterCanonicalTopics(null, "physics"), []);
  assert.deepEqual(filterCanonicalTopics({}, "physics"), []);
});
