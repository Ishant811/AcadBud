import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";
import {
  normalizeQuizResult,
  parseStudyInline,
  parseStudyMarkdown,
  studyAnswerKeyToText,
  studyQuizQuestionsForCopy,
  studyResultToText,
} from "./studyResponse.js";

const here = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(resolve(here, name), "utf8");

test("study Markdown is split into safe content blocks including headings, lists, quotes, code and display math", () => {
  const blocks = parseStudyMarkdown("# Core idea\n\nUse **energy** and $E=mc^2$.\n\n- First\n- Second\n\n> Check the units.\n\n```python\nprint('hi')\n```\n\n$$\nx^2 + y^2\n$$");
  assert.deepEqual(blocks.map((block) => block.type), ["heading", "paragraph", "unordered-list", "quote", "code", "math"]);
  assert.equal(blocks[0].level, 1);
  assert.deepEqual(blocks[2].items, ["First", "Second"]);
  assert.equal(blocks[4].language, "python");
  assert.equal(blocks[4].text, "print('hi')");
  assert.equal(blocks[5].text, "$$x^2 + y^2$$");
});

test("inline study formatting separates strong, emphasis, code and LaTeX without interpreting raw HTML", () => {
  const tokens = parseStudyInline("**Important** _term_ `x = 1` $x^2$ <script>alert(1)</script>");
  assert.deepEqual(tokens.slice(0, 7).map((token) => token.type), ["strong", "text", "emphasis", "text", "code", "text", "math"]);
  assert.ok(tokens.some((token) => token.text?.includes("<script>")), "HTML remains ordinary text for React to escape");
});

test("quiz result accepts the documented questions and answer_key shape", () => {
  const value = normalizeQuizResult({ questions: [{ question: "What is 2+2?", options: ["3", "4"] }], answer_key: { Q1: "B" } });
  assert.equal(value.questions.length, 1);
  assert.deepEqual(value.answerKey, { Q1: "B" });
  assert.equal(normalizeQuizResult("plain text"), null);
  assert.equal(normalizeQuizResult({ result: "not a quiz" }), null);
});

test("copying generated quiz questions excludes the separate answer key", () => {
  const result = { questions: [{ question: "Pick the result", options: ["4", "5"] }], answer_key: { Q1: "A" } };
  const copy = studyQuizQuestionsForCopy(result);
  assert.match(copy, /Pick the result/);
  assert.match(copy, /A\. 4/);
  assert.doesNotMatch(copy, /answer_key|Q1: A/);
  const safeOptions = studyQuizQuestionsForCopy({ questions: [{ question: "Choose", options: [{ label: "4", is_correct: true }, { key: "B", correct: true }] }], answer_key: { Q1: "A" } });
  assert.match(safeOptions, /A\. 4/);
  assert.match(safeOptions, /B\. B/);
  assert.doesNotMatch(safeOptions, /is_correct|correct/);
  assert.equal(studyAnswerKeyToText(result.answer_key), "Q1: A");
});

test("study response UI renders formatted answers and keeps quiz key behind an explicit reveal", () => {
  const component = read("StudyResponse.jsx");
  const pages = read("FreshWorkspacePages.jsx");
  assert.match(component, /<MathContent as="div">\{question\}<\/MathContent>/);
  assert.match(component, /aria-expanded=\{showAnswers\}/);
  assert.match(component, /has not displayed a raw response that might mix questions with the answer key/);
  assert.match(component, /showAnswers \? "Hide answer key" : "Reveal answer key"/);
  assert.match(component, /navigator\.clipboard\?\.writeText\(studyAnswerKeyToText\(quiz\.answerKey\)\)/);
  assert.doesNotMatch(component, /dangerouslySetInnerHTML/);
  assert.match(pages, /<StudyResponse task=\{resultTask\} result=\{aiResult\.result\} \/>/);
  assert.match(pages, /studyQuizQuestionsForCopy\(aiResult\?\.result\)/);
});

test("object results have a stable readable clipboard fallback", () => {
  assert.equal(studyResultToText({ b: 2, a: 1 }), '{\n  "b": 2,\n  "a": 1\n}');
  assert.equal(studyResultToText("notes"), "notes");
});
