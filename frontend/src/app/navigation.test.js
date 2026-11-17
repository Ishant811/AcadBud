import assert from "node:assert/strict";
import test from "node:test";
import { groupsFor, roleFor, PAGE_LABELS } from "./navigation.js";
import { matchQuickNavigation } from "./quickNavigation.js";
const destinations = (context) =>
  groupsFor(roleFor(context), context).flatMap((group) => group.items);
test("students can distinguish studying questions from staff authoring tools", () => {
  const items = destinations({});
  assert.equal(items.find((item) => item.id === "subjects").label, "Syllabus");
  assert.equal(
    items.find((item) => item.id === "quiz-lab").label,
    "Practice quizzes",
  );
  assert.equal(
    items.some((item) => ["admin", "question-bank"].includes(item.id)),
    false,
  );
  assert.equal(
    matchQuickNavigation("assignments", groupsFor("student", {}))[0]?.id,
    "classroom",
  );
  assert.equal(
    matchQuickNavigation("syllabus", groupsFor("student", {}))[0]?.label,
    PAGE_LABELS.subjects,
  );
});
test("staff navigation preserves permissions and uses the same labels for shared destinations", () => {
  const faculty = { faculty_assignments: [{ id: 1 }] };
  assert.equal(
    destinations(faculty).some((item) => item.id === "question-bank"),
    false,
  );
  assert.equal(
    destinations({ ...faculty, can_manage_question_bank: true }).find(
      (item) => item.id === "question-bank",
    ).label,
    "Question studio",
  );
  for (const context of [
    {},
    faculty,
    { is_college_admin: true },
    { is_platform_admin: true },
  ]) {
    for (const item of destinations(context))
      if (item.id !== "admin") assert.equal(item.label, PAGE_LABELS[item.id]);
  }
  assert.equal(
    destinations({ is_college_admin: true }).some(
      (item) => item.id === "question-bank",
    ),
    false,
  );
  assert.equal(
    destinations({ is_platform_admin: true }).some(
      (item) => item.id === "question-bank",
    ),
    true,
  );
});
