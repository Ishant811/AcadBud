import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const read = (path) => readFileSync(resolve(here, path), "utf8");

test("active Question Lab renders math in prompts, options, matrices and verified answers", () => {
  const pages = read("FreshWorkspacePages.jsx");
  assert.match(pages, /import MathContent from "@\/components\/MathContent\.jsx"/);
  assert.match(pages, /<MathContent as="div" className="fresh-question-text">\{item\.question_text/);
  assert.match(pages, /<MathContent>\{option\.text \?\? String\(option\)\}<\/MathContent>/);
  assert.match(pages, /<td key=\{cellIndex\}><MathContent>\{String\(cell \?\? ""\)\}<\/MathContent><\/td>/);
  assert.match(pages, /<MathContent as="div">\{answer\.answer_text\}<\/MathContent>/);
  assert.match(pages, /<MathContent as="div">\{answer\.solution_text\}<\/MathContent>/);
});

test("active Question Bank includes formatted catalogue text and a student-facing live preview", () => {
  const bank = read("FreshQuestionBank.jsx");
  assert.match(bank, /import MathContent from "@\/components\/MathContent\.jsx"/);
  assert.match(bank, /aria-label="Student-facing question preview"/);
  assert.match(bank, /className="fresh-question-preview-prompt"/);
  assert.match(bank, /className="fresh-question-catalogue-prompt"/);
  assert.match(bank, /Open formatted question preview/);
  assert.match(bank, /Draft answers and correctness flags are never shown here/);
});
