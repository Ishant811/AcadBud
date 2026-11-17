import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const pages = readFileSync(resolve(here, "../features/overview/StudentOverview.jsx"), "utf8");
const interfaceStyles = readFileSync(resolve(here, "../styles/workspace-design.css"), "utf8");
const foundation = readFileSync(resolve(here, "../styles/workspace-foundation.css"), "utf8");

test("student dashboard groups progress and key metrics into one labelled snapshot zone", () => {

 const start=pages.indexOf('data-workspace="student-dashboard"');assert.ok(start>=0);const dashboard=pages.slice(start).replace(/\s+/g," ");assert.match(dashboard,/className="ab-dashboard-grid"/);assert.match(dashboard,/className="ab-learning-column"/);assert.match(dashboard,/className="ab-agenda-column"/);assert.ok(dashboard.indexOf("ab-resume")<dashboard.indexOf("ab-course-grid"));assert.match(dashboard,/aria-labelledby="resume-title"/);assert.match(dashboard,/topicSummaryKnown \?/);assert.match(dashboard,/overall == null \? "Unavailable"/);

});


test("the approved course panels and resume surface use semantic colours", () => {
 assert.match(interfaceStyles,/\.ab-resume\s*\{[^}]*background:\s*var\(--study-panel\)/s);assert.match(interfaceStyles,/\.ab-course-card\s*\{[^}]*background:\s*var\(--surface\)/s);assert.doesNotMatch(foundation,/\.fresh-metric:hover\s*\{/);
});
test("the approved dashboard and syllabus layouts collapse on smaller screens", () => {
 assert.match(interfaceStyles,/@media\s*\(max-width:\s*760px\)/);assert.match(foundation,/prefers-reduced-motion/);assert.match(interfaceStyles,/\.ab-course-workspace\s*\{[^}]*grid-template-columns:\s*1fr/s);
});
