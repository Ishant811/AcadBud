import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, "..");
const read = (path) => readFileSync(resolve(src, path), "utf8");

const paletteNames = [
  "lavender-orbit",
  "peach-soda",
  "ocean-pop",
  "mint-arcade",
  "berry-blossom",
  "graphite-neon",
];

function themeBlocks(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks = [];
  for (const match of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = match[1].trim();
    if (!selector.includes(":root")) continue;
    const declarations = Object.fromEntries(
      [...match[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((item) => [item[1], item[2].trim()]),
    );
    blocks.push({ selector, declarations });
  }
  return blocks;
}

function tokensFor(blocks, mode, palette) {
  const tokens = {};
  const apply = (selector) => {
    const block = blocks.find((item) => item.selector === selector);
    if (block) Object.assign(tokens, block.declarations);
  };
  apply(":root");
  if (mode === "dark") apply(':root[data-theme="dark"]');
  if (palette !== "lavender-orbit") apply(`:root[data-palette="${palette}"]`);
  if (mode === "dark" && palette !== "lavender-orbit") {
    apply(`:root[data-theme="dark"][data-palette="${palette}"]`);
  }
  return tokens;
}

function luminance(hex) {
  if (!/^#[\da-f]{6}$/i.test(hex || "")) return null;
  const channel = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = channel.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground, background) {
  const a = luminance(foreground);
  const b = luminance(background);
  assert.notEqual(a, null, `invalid foreground colour: ${foreground}`);
  assert.notEqual(b, null, `invalid background colour: ${background}`);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test("six named palettes define both light and dark semantic colour systems", () => {
  const tokensCss = read("styles/tokens.css");
  const blocks = themeBlocks(tokensCss);
  for (const name of paletteNames) {
    if (name !== "lavender-orbit") {
      assert.ok(blocks.some((block) => block.selector === `:root[data-palette="${name}"]`), `missing light palette ${name}`);
      assert.ok(blocks.some((block) => block.selector === `:root[data-theme="dark"][data-palette="${name}"]`), `missing dark palette ${name}`);
    }
  }
  assert.match(tokensCss, /--bg:\s*var\(--color-bg\)/);
  assert.match(tokensCss, /--accent:\s*var\(--color-accent\)/);
  assert.match(tokensCss, /--line:\s*var\(--color-border\)/);
});

test("primary text, accents and sidebar text meet AA contrast across all twelve palette-mode combinations", () => {
  const blocks = themeBlocks(read("styles/tokens.css"));
  const checks = [
    ["--color-text", ["--color-bg", "--color-surface", "--color-surface-2"]],
    ["--color-text-muted", ["--color-bg", "--color-surface", "--color-surface-2"]],
    ["--color-accent", ["--color-bg", "--color-surface", "--color-surface-2"]],
    ["--color-accent-ink", ["--color-accent-soft"]],
    ["--color-on-accent", ["--color-accent"]],
    ["--color-sidebar-text", ["--color-sidebar"]],
    ["--color-sidebar-muted", ["--color-sidebar"]],
    ["--color-secondary-ink", ["--color-secondary-soft"]],
    ["--color-on-secondary", ["--color-secondary"]],
  ];
  for (const palette of paletteNames) {
    for (const mode of ["light", "dark"]) {
      const tokens = tokensFor(blocks, mode, palette);
      for (const [foreground, backgrounds] of checks) {
        for (const background of backgrounds) {
          const ratio = contrastRatio(tokens[foreground], tokens[background]);
          assert.ok(ratio >= 4.5, `${palette}/${mode}: ${foreground} on ${background} is ${ratio.toFixed(2)}:1`);
        }
      }
    }
  }
});

test("appearance preferences persist the selected palette and display mode separately", () => {
  const hook = read("app/useWorkspaceShell.js");
  const controller = read("app/useWorkspaceController.js");
  const shell = read("components/layout/FreshAppShell.jsx");
  const pages = read("features/fresh/FreshWorkspacePages.jsx");
  assert.match(hook, /localStorage\.getItem\("acadbud_theme_v2"\)/);
  assert.match(hook, /localStorage\.getItem\("acadbud_palette_v1"\)/);
  assert.match(hook, /root\.dataset\.palette = palette/);
  assert.match(hook, /localStorage\.setItem\("acadbud_palette_v1", palette\)/);
  assert.match(controller, /setPalette/);
  assert.match(controller, /palette,/);
  assert.match(shell, /data-palette=\{palette\}/);
  for (const label of ["Lavender Orbit", "Peach Soda", "Ocean Pop", "Mint Arcade", "Berry Blossom", "Graphite Neon"]) {
    assert.ok(pages.includes(label), `missing appearance selection ${label}`);
  }
  assert.match(pages, /\[\["system", "System", "Follows your device"\], \["light", "Light", "Bright and airy"\], \["dark", "Dark", "Easy on the eyes"\]\]/);
});
