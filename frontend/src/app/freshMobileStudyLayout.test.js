import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const read = (path) => readFileSync(resolve(here, "..", path), "utf8");
const appCss = read("styles/app.css");
const interfaceCss = read("styles/fresh-interface.css");
const polishCss = read("styles/fresh-finish-polish.css");

test("mobile Syllabus Studio overrides the later tablet grid instead of trapping content in a narrow first track", () => {
  assert.ok(appCss.indexOf("fresh-interface.css") < appCss.indexOf("fresh-finish-polish.css"), "the polish sheet loads after the interface sheet");
  assert.match(polishCss, /\.fresh-syllabus-layout\s*\{\s*grid-template-columns:\s*minmax\(180px,\s*\.34fr\)\s+minmax\(0,\s*1fr\);\s*\}/);
  const tabletRule = polishCss.lastIndexOf(".fresh-syllabus-layout { grid-template-columns: minmax(180px, .34fr) minmax(0, 1fr); }");
  const mobileReset = polishCss.lastIndexOf(".fresh-syllabus-layout { grid-template-columns: minmax(0, 1fr); width: 100%; }");
  assert.ok(mobileReset > tabletRule, "the single-column phone rule must win the cascade");
  assert.match(polishCss, /\.fresh-syllabus-layout\s*>\s*\.fresh-syllabus-main\s*\{[^}]*grid-column:\s*1\s*\/\s*-1;[^}]*min-width:\s*0;/s);
  assert.match(polishCss, /\.fresh-syllabus-toolbar\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\);/);
  assert.match(interfaceCss, /\.fresh-mobile-subject\s*\{\s*display:\s*none;/);
  assert.match(interfaceCss, /\.fresh-mobile-subject\s*\{\s*display:\s*grid;/);
  assert.match(polishCss, /\.fresh-syllabus-layout\s*>\s*\.fresh-subject-rail\s*\{\s*display:\s*none;/);
});

test("mobile Question Lab keeps its panes within the viewport and lets long equations and matrices scroll locally", () => {
  assert.match(polishCss, /\.fresh-question-workspace\s*\{\s*width:\s*100%;\s*grid-template-columns:\s*minmax\(0,\s*1fr\);/);
  assert.match(polishCss, /\.fresh-question-lab-workspace\s+\.fresh-question-entry-main,[\s\S]*?\.fresh-question-lab-workspace\s+\.fresh-practice-card\s*\{\s*overflow-wrap:\s*anywhere;/);
  assert.match(polishCss, /\.fresh-question-lab-workspace\s+mjx-container\[jax="CHTML"\]\s*\{[^}]*max-width:\s*100%;[^}]*overflow-x:\s*auto;/s);
  assert.match(polishCss, /\.fresh-question-lab-workspace\s+\.fresh-matrix-table\s*\{[^}]*overflow-x:\s*auto;/s);
  assert.match(polishCss, /\.fresh-question-lab-workspace\s+\.fresh-question-sidebar\s*,[\s\S]*?\.fresh-question-lab-workspace\s+\.fresh-answer-reveal\s*\{\s*min-width:\s*0;\s*max-width:\s*100%;/);
});

test("very narrow phones get a stacked question index and usable practice navigation controls", () => {
  assert.match(polishCss, /\.fresh-question-entry\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\);/);
  assert.match(polishCss, /\.fresh-practice-navigation\s*\{\s*display:\s*grid;\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);/);
  assert.match(polishCss, /\.fresh-practice-navigation\s*>\s*span\s*\{\s*grid-column:\s*1\s*\/\s*-1;/);
});
