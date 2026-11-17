import { readStudyFeatures } from "../../scripts/source-contracts.mjs";
import test from "node:test";
import postcss from "postcss";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (file) =>
  readFileSync(new URL("../" + file, import.meta.url), "utf8");
const foundation = read("styles/workspace-foundation.css").replace(/\s+/g, " ");
const features = read("styles/workspace-features.css").replace(/\s+/g, " ");
const reference = read("styles/workspace-design.css");

test("the active interface has one foundation and no previous motion or polish layers", () => {
  const css = read("styles/app.css");
  assert.match(css, /workspace-foundation/);
  assert.match(css, /workspace-design/);
  assert.match(css, /workspace-features/);
  assert.doesNotMatch(
    css,
    /workspace-interface|workspace-polish|workspace-motion/,
  );
});
test("route transitions restart at the page boundary after lazy content is ready", () => {
  const routes = read("app/WorkspacePageRoutes.jsx");
  assert.match(routes, /<RouteSurface key=\{workspace\.page\}/);
  assert.match(routes, /heading\.focus\(\{ preventScroll: true \}\)/);
  assert.match(foundation, /\.ab-route-surface\s*\{[^}]*animation:/s);
});
test("navigation drawers, search panels and status feedback have short entrances", () => {
  for (const selector of [
    ".ab-mobile-drawer",
    ".ab-command-results",
    ".ab-inbox",
    ".ab-status-notice",
  ])
    assert.ok(foundation.includes(selector));
  assert.match(foundation, /@keyframes ab-drawer-in/);
  assert.match(foundation, /@keyframes ab-panel-enter/);
});
test("content is never hidden waiting for a scroll listener or intersection observer", () => {
  const shell = read("components/layout/WorkspaceShell.jsx");
  assert.doesNotMatch(shell, /IntersectionObserver|addEventListener\("scroll"/);
  assert.doesNotMatch(foundation, /animation-delay/);
  assert.match(foundation, /\.ab-route-surface[^}]*\.28s/s);
});
test("interactive controls communicate selection through shape and colour", () => {
  assert.match(foundation, /\.ab-navigation-link\.is-current:before/);
  assert.match(features, /\.fresh-quiz-option\.is-selected/);
  assert.match(features, /\.fresh-practice-option\.is-selected/);
  assert.match(features, /\.ab-setup-steps \.is-current > span/);
  assert.match(foundation, /\.fresh-progress > span[^}]*transition: width/s);
});
test("the foundation provides one reduced-motion override for all descendants and pseudo-elements", () => {
  assert.match(foundation, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(
    foundation,
    /\*, \*:before, \*:after \{ animation: none !important; transition: none !important; scroll-behavior: auto !important;/,
  );
});
test("syllabus navigation animates a newly selected course surface without scroll effects", () => {
  const pages = readStudyFeatures();
  assert.match(pages, /className="ab-course-main" key=/);
  assert.match(pages, /data-direction=\{syllabusDirection\}/);
  assert.match(reference, /@keyframes ab-page-enter/);
  assert.match(reference, /\.ab-course-main\s*\{[^}]*animation:/s);
});
test("question and answer controls retain explicit selected, hidden and pending states", () => {
  const pages = readStudyFeatures();
  assert.match(pages, /ariaExpanded=\{Boolean\(answer\)\}/);
  assert.match(pages, /busyAnswers\[String\(item\.id\)\]/);
  assert.match(features, /\.fresh-answer-reveal/);
  assert.match(features, /\.fresh-topic-index-choice\.active/);
});
test("loading skeleton animation is bounded and never conveys invented data", () => {
  const primitive = read("components/ui/WorkspacePrimitives.jsx");
  assert.match(primitive, /aria-busy="true"/);
  assert.match(primitive, /ab-skeleton-\$\{shape\}`\}\s+aria-hidden="true"/);
  assert.match(foundation, /ab-loading-breathe 1\.8s ease-in-out 3/);
  assert.doesNotMatch(primitive, /aria-valuenow|% complete/);
});
test("new workflow surfaces share reduced-motion support with the global shell", () => {
  assert.match(features, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(features, /animation: none !important/);
  assert.match(foundation, /transition: none !important/);
});

test("every active animation uses a defined keyframe, and interactive card entrances release hover transforms", () => {
  const css = postcss.parse(foundation + "\n" + features + "\n" + reference);
  const names = new Set();
  css.walkAtRules((rule) => {
    if (rule.name === "keyframes") names.add(rule.params);
  });
  css.walkDecls((decl) => {
    if (!["animation", "animation-name"].includes(decl.prop)) return;
    for (const name of decl.value.matchAll(/(?:^|,)\s*(ab-[\w-]+)/g))
      assert.ok(names.has(name[1]), "missing keyframe " + name[1]);
  });
  for (const source of [features, reference])
    for (const animation of source.matchAll(
      /animation:\s*(ab-card-enter[^;]*);/g,
    ))
      assert.match(animation[1], /backwards$/);
});
