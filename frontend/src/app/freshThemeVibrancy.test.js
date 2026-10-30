import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, "..");
const read = (path) => readFileSync(resolve(src, path), "utf8");
const palettes = ["lavender-orbit", "peach-soda", "ocean-pop", "mint-arcade", "berry-blossom", "graphite-neon"];

function themeBlocks(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((match) => ({
      selector: match[1].trim(),
      declarations: Object.fromEntries([...match[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((item) => [item[1], item[2].trim()])),
    }))
    .filter((block) => block.selector.includes(":root"));
}

function tokensFor(blocks, mode, palette) {
  const values = {};
  const selectors = [
    ":root",
    ...(mode === "dark" ? [':root[data-theme="dark"]'] : []),
    ...(palette !== "lavender-orbit" ? [`:root[data-palette="${palette}"]`] : []),
    ...(mode === "dark" && palette !== "lavender-orbit" ? [`:root[data-theme="dark"][data-palette="${palette}"]`] : []),
  ];
  for (const selector of selectors) {
    const block = blocks.find((item) => item.selector === selector);
    if (block) Object.assign(values, block.declarations);
  }
  return values;
}

function luminance(hex) {
  if (!/^#[\da-f]{6}$/i.test(hex || "")) return null;
  const rgb = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrast(a, b) {
  const x = luminance(a);
  const y = luminance(b);
  assert.notEqual(x, null, `expected hex foreground, received ${a}`);
  assert.notEqual(y, null, `expected hex background, received ${b}`);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

test("all six palettes provide tertiary, quaternary, and info shades in light and dark modes", () => {
  const blocks = themeBlocks(read("styles/tokens.css"));
  for (const palette of palettes) {
    for (const mode of ["light", "dark"]) {
      const tokens = tokensFor(blocks, mode, palette);
      for (const name of ["tertiary", "quaternary", "info"]) {
        for (const suffix of ["", "-ink", "-soft"]) {
          assert.match(tokens[`--color-${name}${suffix}`] || "", /^#[\da-f]{6}$/i, `${palette}/${mode} must define --color-${name}${suffix}`);
        }
      }
      for (const [ink, soft] of [
        ["--color-tertiary-ink", "--color-tertiary-soft"],
        ["--color-quaternary-ink", "--color-quaternary-soft"],
        ["--color-info-ink", "--color-info-soft"],
      ]) {
        assert.ok(contrast(tokens[ink], tokens[soft]) >= 4.5, `${palette}/${mode}: ${ink} contrast is below WCAG AA`);
      }
    }
  }
});

test("colourful visual treatments use shared semantic tokens, not component-specific hex patches", () => {
  const interfaceCss = read("styles/fresh-interface.css");
  const polishCss = read("styles/fresh-finish-polish.css");
  const workspace = read("features/fresh/FreshWorkspacePages.jsx");
  const collegeAdmin = read("features/fresh/FreshCollegeAdmin.jsx");
  assert.match(interfaceCss, /--f-tertiary:\s*var\(--color-tertiary\)/);
  assert.match(interfaceCss, /--f-quaternary:\s*var\(--color-quaternary\)/);
  assert.match(polishCss, /var\(--f-chart-1\)[\s\S]*var\(--f-chart-4\)/);
  assert.match(polishCss, /\.fresh-metric\.tone-tertiary::before/);
  assert.match(polishCss, /\.fresh-metric\.tone-quaternary::before/);
  assert.match(workspace, /tone="tertiary"/);
  assert.match(workspace, /tone="quaternary"/);
  assert.match(collegeAdmin, /fresh-metric tone-quaternary/);
  assert.doesNotMatch(polishCss, /#[0-9a-f]{3,8}\b/i, "new colour treatments must use shared tokens");
});
