import assert from "node:assert/strict";
import test from "node:test";
import { matchQuickNavigation } from "./quickNavigation.js";

const studentGroups = [
  { label: "Learn", items: [{ id: "home", label: "Overview" }, { id: "subjects", label: "Syllabus studio" }, { id: "papers", label: "Question lab" }, { id: "quiz-lab", label: "Quiz Lab" }] },
  { label: "Tools", items: [{ id: "bookmarks", label: "Revision queue" }, { id: "flashcards", label: "Flashcards" }, { id: "settings", label: "Preferences" }] },
];

test("quick navigation uses the destinations available to the current role", () => {
  assert.deepEqual(matchQuickNavigation("syll", studentGroups).map((item) => item.id), ["subjects"]);
  assert.deepEqual(matchQuickNavigation("saved", studentGroups).map((item) => item.id), ["bookmarks"]);
  assert.deepEqual(matchQuickNavigation("flash card", studentGroups).map((item) => item.id), ["flashcards"]);
  assert.deepEqual(matchQuickNavigation("mock exam", studentGroups).map((item) => item.id), ["quiz-lab"]);
  assert.deepEqual(matchQuickNavigation("theme", studentGroups).map((item) => item.id), ["settings"]);
  assert.deepEqual(matchQuickNavigation("admin", studentGroups), []);
});

test("quick navigation ignores short queries and deduplicates grouped destinations", () => {
  assert.deepEqual(matchQuickNavigation("a", studentGroups), []);
  const groups = [...studentGroups, { label: "Duplicate", items: [{ id: "subjects", label: "Syllabus" }] }];
  assert.equal(matchQuickNavigation("syll", groups).length, 1);
});
