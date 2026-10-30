import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, "..");
const read = (path) => readFileSync(resolve(src, path), "utf8");

test("the shared motion system is loaded after the active Study Nook styles", () => {
  const appStyles = read("styles/app.css");
  assert.match(appStyles, /fresh-interface\.css/);
  assert.match(appStyles, /fresh-entry-experience\.css/);
  assert.match(appStyles, /fresh-finish-polish\.css/);
  assert.match(appStyles, /fresh-motion-system\.css/);
  assert.ok(appStyles.indexOf("fresh-motion-system.css") > appStyles.indexOf("fresh-finish-polish.css"));
});

test("routed workspace transitions replay only when the page changes and respect reduced motion", () => {
  const shell = read("components/layout/FreshAppShell.jsx");
  assert.match(shell, /const contentMotionRef = useRef\(null\)/);
  assert.match(shell, /classList\.add\("fresh-motion-enter"\)/);
  assert.match(shell, /classList\.remove\("fresh-motion-enter"\)/);
  assert.match(shell, /prefers-reduced-motion: reduce/);
  assert.match(shell, /\}, \[page\]\)/);
  assert.match(shell, /ref=\{contentMotionRef\} className="fresh-content"/);
});

test("motion styles cover route entry, auth steps, onboarding, drawers, reveals and meaningful feedback", () => {
  const css = read("styles/fresh-motion-system.css");
  for (const token of ["--motion-fast", "--motion-standard", "--motion-enter", "--motion-ease-out"]) {
    assert.ok(css.includes(token), `missing shared motion token ${token}`);
  }
  for (const selector of [
    ".fresh-content.fresh-motion-enter > .fresh-workspace",
    ".fresh-auth-form-view",
    ".fresh-onboarding-body",
    ".fresh-mobile-drawer",
    ".fresh-search-results",
    ".fresh-answer-reveal",
    ".fresh-question-editor",
    ".fresh-onboarding-complete-mark",
  ]) {
    assert.ok(css.includes(selector), `missing motion treatment for ${selector}`);
  }
  assert.match(css, /@keyframes fresh-motion-page-enter/);
  assert.match(css, /@keyframes fresh-motion-success-pop/);
});

test("workspace page motion is perceptible and staggered across real page content", () => {
  const shell = read("components/layout/FreshAppShell.jsx");
  const css = read("styles/fresh-motion-system.css");
  assert.match(shell, /const cleanupTimer = reducedMotion \? null : window\.setTimeout\(\(\) => element\.classList\.remove\("fresh-motion-enter"\), 1350\)/);
  assert.match(shell, /if \(cleanupTimer != null\) window\.clearTimeout\(cleanupTimer\)/);
  assert.match(css, /--motion-enter:\s*520ms/);
  assert.match(css, /fresh-motion-section-enter 560ms/);
  assert.match(css, /translate3d\(0, 22px, 0\)/);
  for (const selector of [
    ".fresh-workspace > *",
    ".fresh-metric-grid > *",
    ".fresh-platform-workstreams > *",
    ".fresh-course-list > *",
    ".fresh-question-stream > *",
    ".fresh-admin-rail > button",
    ".fresh-revision-list > *",
    ".fresh-deadline-board .fresh-deadline-line",
    ".fresh-wire-feed > *",
    ".fresh-import-queue > *",
    ".fresh-settings-content > .fresh-surface",
    ".fresh-college-admin-main > section",
    ".fresh-question-records > .fresh-question-record",
    ".fresh-audit-event-list > *",
  ]) assert.ok(css.includes(selector), `missing page/item choreography for ${selector}`);
});

test("selection, cards and progress have visible feedback beyond the route entrance", () => {
  const css = read("styles/fresh-motion-system.css");
  for (const selector of [
    ".fresh-nav-item.is-active",
    ".fresh-mobile-bottom-nav button.is-active",
    ".fresh-unit-group.selected > .fresh-unit-head",
    ".fresh-topic-index > button:hover",
    ".fresh-platform-workstream:hover",
    ".fresh-progress span::after",
    ".fresh-form-surface",
    ".fresh-schedule-board .fresh-agenda-day",
    ".fresh-faculty-work .fresh-assignment-row",
    ".fresh-ai-task-grid > button",
  ]) assert.ok(css.includes(selector), `missing interaction feedback for ${selector}`);
  assert.match(css, /@keyframes fresh-motion-selection/);
  assert.match(css, /@keyframes fresh-motion-progress-sheen/);
});

test("the motion system has an explicit reduced-motion override for every introduced entrance animation", () => {
  const css = read("styles/fresh-motion-system.css");
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(css, /animation:\s*none\s*!important/);
  assert.match(css, /transition-duration:\s*\.01ms\s*!important/);
  assert.match(css, /scroll-behavior:\s*auto\s*!important/);
});

test("syllabus expands units and animates topic changes and settled filter results independently of route entry", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const css = read("styles/fresh-motion-system.css");
  assert.match(pages, /fresh-syllabus-topics-expand/);
  assert.match(pages, /fresh-syllabus-unit-enter/);
  assert.match(pages, /fresh-topic-workbench-interaction\$\{topicTransitionActive && !subjectTransitionVisible \? " is-topic-changing" : ""\}/);
  assert.match(pages, /fresh-topic-status-feedback/);
  assert.match(pages, /fresh-unit-stack\$\{filterMotion \? " is-updating" : ""\}/);
  assert.match(pages, /\}, \[query, filter, selectedSubjectId, subjectTransitionVisible\]\)/);
  assert.match(pages, /const navigateTopic = \(topic\) =>/);
  for (const name of ["fresh-syllabus-topics-open", "fresh-syllabus-filter-update", "fresh-syllabus-topic-change"]) {
    assert.ok(css.includes(`@keyframes ${name}`), `missing ${name} interaction animation`);
  }
  assert.match(css, /\.fresh-unit-stack\.is-updating\s*\{\s*animation:/);
});

test("Question Lab animates topic selection, debounced result changes, question entry, and answer reveal", () => {
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  const css = read("styles/fresh-motion-system.css");
  assert.match(pages, /fresh-topic-index-choice\$\{selected \? " active" : ""\}/);
  assert.match(pages, /fresh-question-topic-banner-interaction.*key=\{`question-topic-\$\{topic\.id\}`\}/);
  assert.match(pages, /fresh-question-stream-interaction\$\{resultsMotion \? " is-updating" : ""\}/);
  assert.match(pages, /fresh-question-entry-interaction/);
  assert.match(pages, /fresh-answer-reveal/);
  assert.match(pages, /\}, \[query, year, questionOrder, selectedTopicId, paperCategory\]\)/);
  for (const name of ["fresh-question-topic-change", "fresh-question-results-update", "fresh-question-card-enter", "fresh-question-answer-open"]) {
    assert.ok(css.includes(`@keyframes ${name}`), `missing ${name} interaction animation`);
  }
  assert.match(css, /\.fresh-question-stream-interaction\.is-updating\s*\{\s*animation:/);
});

test("all newly added syllabus and Question Lab interaction animations honour reduced-motion settings", () => {
  const css = read("styles/fresh-motion-system.css");
  const reducedMotionBlocks = css.split(/@media\s*\(prefers-reduced-motion:\s*reduce\)/).slice(1).join("\n");
  for (const selector of [
    ".fresh-syllabus-unit-enter",
    ".fresh-syllabus-topics-expand",
    ".fresh-unit-stack.is-updating",
    ".fresh-topic-workbench-interaction",
    ".fresh-question-topic-banner-interaction",
    ".fresh-question-stream-interaction.is-updating",
    ".fresh-question-entry-interaction",
    ".fresh-answer-reveal",
  ]) assert.ok(reducedMotionBlocks.includes(selector), `reduced-motion override missing ${selector}`);
  assert.match(reducedMotionBlocks, /animation:\s*none\s*!important/);
});
