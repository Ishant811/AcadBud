import { readActiveStyles } from "../../../scripts/source-contracts.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import postcss from "postcss";

const styles = readActiveStyles();

test("academic controls retain visible focus, expanded, invalid and disabled states", () => {
  assert.match(styles, /:focus-visible\s*\{/);
  assert.match(styles, /\.ab-control-trigger\[aria-expanded="true"\]/);
  assert.match(styles, /\.ab-control-trigger\[aria-invalid="true"\]:focus-visible/);
  assert.match(styles, /\.ab-control-trigger:disabled/);
});

test("Syllabus Studio subject navigation has distinct selected and mobile states", () => {
  assert.match(styles, /\.ab-course-outline button\.is-active/);
  assert.match(styles, /@media\s*\(max-width: 760px\)/);
  assert.match(styles, /\.ab-course-workspace\s*\{[^}]*grid-template-columns:\s*1fr/s);
});

test("selector polish preserves reduced-motion preferences", () => {
  const reductions = [];
  postcss.parse(styles).walkAtRules("media", (rule) => {
    if (!/prefers-reduced-motion:\s*reduce/.test(rule.params)) return;
    rule.walkDecls((declaration) => {
      if (/animation|transition/.test(declaration.prop) && /none|0\.01ms|0s/.test(declaration.value)) reductions.push(declaration);
    });
  });
  assert.ok(reductions.length, "The shipped styles must implement the motion preference");
});
