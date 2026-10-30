import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const pages = readFileSync(resolve(here, "../features/fresh/FreshWorkspacePages.jsx"), "utf8");
const interfaceStyles = readFileSync(resolve(here, "../styles/fresh-interface.css"), "utf8");
const polishStyles = readFileSync(resolve(here, "../styles/fresh-finish-polish.css"), "utf8");

test("student dashboard groups progress and key metrics into one labelled snapshot zone", () => {
  const start = pages.indexOf('data-workspace="student-dashboard"');
  const end = pages.indexOf("function DeadlineLine", start);
  assert.ok(start >= 0 && end > start, "student dashboard source should be present");
  const dashboard = pages.slice(start, end);
  assert.match(dashboard, /<section className="fresh-snapshot-group" aria-label="Semester snapshot and key indicators">/);
  assert.ok(dashboard.indexOf("fresh-progress-hero") < dashboard.indexOf("fresh-metric-grid four"));
  assert.ok(dashboard.indexOf("fresh-metric-grid four") < dashboard.indexOf("fresh-student-grid"));
  assert.match(dashboard, /<\/section>\s*<Surface className="fresh-progress-summary"[\s\S]*?<\/Surface>\s*<Surface className="fresh-next-step-board">[\s\S]*?<div className="fresh-student-grid">/);
});

test("snapshot, section bands, and hover surfaces use shared semantic tokens", () => {
  assert.match(interfaceStyles, /--f-surface-section:\s*color-mix/);
  assert.match(interfaceStyles, /--f-surface-overview:\s*color-mix/);
  assert.match(interfaceStyles, /--f-row-hover:\s*color-mix/);
  assert.match(interfaceStyles, /\.fresh-snapshot-group\s*\{[^}]*background:[^}]*var\(--f-surface-overview\)/s);
  assert.match(polishStyles, /\.fresh-surface > \.fresh-section-title:first-child\s*\{[^}]*background:[^}]*var\(--f-surface-section\)/s);
  assert.match(polishStyles, /\.fresh-course-row:hover,[\s\S]*?\.fresh-topic-signal:hover,[\s\S]*?transform: translateX\(2px\)/);
  assert.doesNotMatch(polishStyles, /\.fresh-metric:hover\s*\{/, "non-actionable metric cards must not advertise clickability via hover lift");
});

test("composition refinement preserves responsive and reduced-motion handling", () => {
  assert.match(interfaceStyles, /@media \(max-width: 760px\)[\s\S]*?\.fresh-snapshot-group[\s\S]*?border-radius: 18px/);
  assert.match(polishStyles, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(polishStyles, /\.fresh-course-row,\s*\.fresh-topic-signal/);
});
