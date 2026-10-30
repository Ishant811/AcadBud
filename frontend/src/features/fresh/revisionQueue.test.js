import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const readFrontend = (path) => readFileSync(resolve(here, path), "utf8");
const readRepo = (path) => readFileSync(resolve(here, "../../../../", path), "utf8");

test("revision queue renders saved question math, options, matrices and figures", () => {
  const pages = readFrontend("FreshWorkspacePages.jsx");
  const start = pages.indexOf("function FreshBookmarks({ w }) {");
  const end = pages.indexOf("\nfunction FreshImports({ w }) {", start);
  assert.ok(start >= 0 && end > start, "active Revision Queue component should exist");
  const revisionQueue = pages.slice(start, end);
  assert.match(revisionQueue, /<MathContent as="div" className="fresh-revision-question">/);
  assert.match(revisionQueue, /item\.options\?\.length > 0/);
  assert.match(revisionQueue, /item\.matrix_data\?\.length > 0/);
  assert.match(revisionQueue, /item\.image_url && <img/);
  assert.match(revisionQueue, /aria-label="Search saved questions"/);
  assert.match(revisionQueue, /item\.paper_code/);
});

test("bookmark response includes navigation identifiers without answer-key fields", () => {
  const router = readRepo("backend/app/routers/learning_tools.py");
  const schema = readRepo("backend/app/schemas/learning_tools.py");
  assert.match(router, /"topic_id": topic\.id/);
  assert.match(router, /"subject_id": subject\.id/);
  assert.match(router, /"image_url": question\.image_url/);
  assert.match(router, /\{"key": str\(option\.get\("key", ""\)\), "text": str\(option\.get\("text", ""\)\)\}/);
  const bookmarkOut = schema.slice(schema.indexOf("class BookmarkOut"), schema.indexOf("class StudyPlanCreate"));
  assert.match(bookmarkOut, /topic_id: int \| None/);
  assert.match(bookmarkOut, /subject_id: int \| None/);
  assert.match(bookmarkOut, /image_url: str \| None/);
  assert.doesNotMatch(bookmarkOut, /answer_text|solution_text|is_correct/);
});
