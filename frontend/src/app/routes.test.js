import test from "node:test";
import assert from "node:assert/strict";
import {
  locationForPage,
  mergeStudySearch,
  pageFromPath,
  pathForPage,
  studySelectionFromSearch,
} from "./routes.js";

test("known page paths map to stable IDs and back", () => {
  assert.equal(pageFromPath("/papers"), "papers");
  assert.equal(pageFromPath("/quiz-lab"), "quiz-lab");
  assert.equal(pageFromPath("/quiz-lab/42"), "quiz-lab");
  assert.equal(pageFromPath("/classroom"), "classroom");
  assert.equal(pageFromPath("/flashcards"), "flashcards");
  assert.equal(pathForPage("classroom"), "/classroom");
  assert.equal(pathForPage("quiz-lab"), "/quiz-lab");
  assert.equal(pathForPage("flashcards"), "/flashcards");
  assert.equal(pageFromPath("/papers/"), "papers");
  assert.equal(pathForPage("question-bank"), "/question-bank");
  assert.equal(pageFromPath("/unknown"), null);
});

test("study selections can be restored from a shareable URL", () => {
  assert.deepEqual(
    studySelectionFromSearch("?subject_id=12&topic_id=87&category=practice"),
    { subjectId: "12", topicId: "87", category: "practice" },
  );
  assert.deepEqual(studySelectionFromSearch(""), {
    subjectId: "",
    topicId: "",
    category: "pyq",
  });
});

test("study URL updates preserve other selections and remove empty values", () => {
  assert.equal(
    mergeStudySearch("?subject_id=12&topic_id=87&category=practice", {
      topic_id: null,
      category: null,
    }),
    "subject_id=12",
  );
});

test("navigation keeps study selections only on relevant pages", () => {
  assert.deepEqual(
    locationForPage("papers", "?subject_id=12", { topic_id: 87 }),
    {
      pathname: "/papers/12/87",
      search: "",
    },
  );
  assert.deepEqual(locationForPage("settings", "?subject_id=12"), {
    pathname: "/settings",
    search: "",
  });
});

test("admin workstream navigation keeps only an allowed section in the URL", async () => {
  const { locationForPage } = await import("./routes.js");
  assert.deepEqual(
    locationForPage("admin", "?subject_id=9&section=users", { section: "curriculum" }, "/home"),
    { pathname: "/admin", search: "?section=curriculum" },
  );
  assert.deepEqual(
    locationForPage("admin", "?subject_id=9", { section: "audit" }, "/home"),
    { pathname: "/admin", search: "?section=audit" },
  );
  assert.deepEqual(
    locationForPage("admin", "?section=audit", undefined, "/admin"),
    { pathname: "/admin", search: "?section=audit" },
  );
  assert.deepEqual(
    locationForPage("admin", "?section=users&unsafe=1", undefined, "/admin"),
    { pathname: "/admin", search: "?section=users" },
  );
  assert.deepEqual(
    locationForPage("admin", "?section=delete-everything", { section: "delete-everything" }, "/home"),
    { pathname: "/admin", search: "" },
  );
});

test("returning to the syllabus preserves the selected subject and topic", () => {
  assert.deepEqual(
    locationForPage("subjects", "?category=practice", { subject_id: 12, topic_id: 87 }, "/papers/12/87"),
    { pathname: "/subjects/12", search: "?category=practice&topic_id=87" },
  );
  assert.deepEqual(
    locationForPage("subjects", "", { subject_id: 12, topic_id: null }, "/papers/12/87"),
    { pathname: "/subjects/12", search: "" },
  );
});


test("Quiz Lab carries only supported syllabus and saved-question launch context", () => {
  assert.deepEqual(
    locationForPage("quiz-lab", "?subject_id=4&topic_id=8&source=saved&category=pyq&search=matrix&exam_year=2025&unsafe=1", undefined, "/quiz-lab"),
    { pathname: "/quiz-lab", search: "?subject_id=4&topic_id=8&source=saved&category=pyq&search=matrix&exam_year=2025" },
  );
  assert.deepEqual(
    locationForPage("quiz-lab", "?subject_id=4&token=secret", { source: "saved" }, "/bookmarks"),
    { pathname: "/quiz-lab", search: "?source=saved" },
  );
});


test("settings navigation preserves valid sections and drops unrelated query state", () => {
  assert.deepEqual(locationForPage("settings", "?section=privacy&subject_id=12", undefined, "/settings"), { pathname: "/settings", search: "?section=privacy" });
  assert.deepEqual(locationForPage("settings", "?section=audit", {section: "security"}, "/admin"), { pathname: "/settings", search: "?section=security" });
  assert.deepEqual(locationForPage("settings", "?section=audit", undefined, "/admin"), { pathname: "/settings", search: "" });
  assert.deepEqual(locationForPage("settings", "?section=invalid", undefined, "/settings"), { pathname: "/settings", search: "" });
});
