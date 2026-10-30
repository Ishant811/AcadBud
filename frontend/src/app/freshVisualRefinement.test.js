import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const styles = readFileSync(resolve(here, "../styles/fresh-finish-polish.css"), "utf8");
const interfaceStyles = readFileSync(resolve(here, "../styles/fresh-interface.css"), "utf8");

test("shared workspace visual refinement creates clear page, section, and metric hierarchy", () => {
  const refinement = styles.split("/* Visual refinement checkpoint 10:")[1] || "";
  assert.ok(refinement.length > 1000, "checkpoint 10 visual rules should exist");
  assert.match(refinement, /\.fresh-workspace > \.fresh-page-head/);
  assert.match(refinement, /\.fresh-page-head::before/);
  assert.match(refinement, /\.fresh-page-head::after/);
  assert.match(refinement, /\.fresh-section-title\s*\{[^}]*border-bottom/s);
  assert.match(refinement, /\.fresh-metric::before/);
  assert.match(refinement, /\.fresh-breadcrumb b\s*\{/);
});

test("shared workspace visual refinement adapts to narrow screens, hover capability, dark tokens, and reduced motion", () => {
  const refinement = styles.split("/* Visual refinement checkpoint 10:")[1] || "";
  assert.match(refinement, /@media \(max-width: 900px\)[\s\S]*?flex-direction: column/);
  assert.match(refinement, /@media \(max-width: 760px\)/);
  assert.match(refinement, /@media \(max-width: 420px\)/);
  assert.match(refinement, /@media \(hover: hover\) and \(pointer: fine\)/);
  assert.match(refinement, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(refinement, /var\(--f-paper\)/);
  assert.match(refinement, /var\(--f-sage-strong\)/);
  assert.doesNotMatch(refinement, /#[0-9a-f]{3,8}\b/i, "new rules should use theme tokens rather than hard-coded colors");
});


test("visual hierarchy separates page surfaces, supporting cards, and interactive rows", () => {
  assert.match(interfaceStyles, /--f-surface-subtle:\s*color-mix/);
  assert.match(interfaceStyles, /--f-surface-layer:\s*color-mix/);
  assert.match(interfaceStyles, /--f-surface-selected:\s*color-mix/);
  assert.match(interfaceStyles, /--f-shadow-panel:/);
  assert.match(interfaceStyles, /--f-shadow-card:/);
  assert.match(interfaceStyles, /--f-shadow-hover:/);
  assert.doesNotMatch(styles, /--f-surface-subtle:/, "visual hierarchy tokens stay in the canonical active interface stylesheet");
  assert.match(styles, /\.fresh-section-title::after\s*\{[^}]*background:\s*linear-gradient/s);
  assert.match(interfaceStyles, /\.fresh-unit-group\.selected\s*\{[^}]*inset 3px 0 0/s);
  assert.match(styles, /\.fresh-empty\s*\{[^}]*border:\s*1px dashed/s);
  assert.match(interfaceStyles, /\.fresh-surface\s*\{[^}]*box-shadow:\s*var\(--f-shadow-card/s);
  assert.match(interfaceStyles, /\.fresh-unit-head\s*\{[^}]*var\(--f-surface-layer/s);
});

test("dashboard metrics use distinct, theme-aware cards across desktop and responsive layouts", () => {
  assert.match(interfaceStyles, /\.fresh-metric-grid\.four\s*\{[^}]*gap:\s*10px/s);
  assert.match(interfaceStyles, /\.fresh-metric-grid\.four\s*>\s*\.fresh-metric\s*\{[^}]*border-radius:\s*14px/s);
  assert.match(interfaceStyles, /\.fresh-metric-grid\.four\s*>\s*\.fresh-metric\.tone-sage\s*\{[^}]*var\(--f-sage\)/s);
  assert.match(interfaceStyles, /\.fresh-metric-grid\.four\s*>\s*\.fresh-metric\.tone-clay\s*\{[^}]*var\(--f-clay-soft\)/s);
  assert.match(interfaceStyles, /@media \(max-width: 760px\)[\s\S]*?\.fresh-metric-grid\.four[\s\S]*?grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
  assert.doesNotMatch(interfaceStyles, /background:\s*transparent\s*!important/, "stat cards must retain their own theme-aware surface treatment");
});
