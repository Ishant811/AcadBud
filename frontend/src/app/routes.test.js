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
