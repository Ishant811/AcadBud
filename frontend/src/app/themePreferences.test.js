import { readStudyFeatures } from "../../scripts/source-contracts.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import postcss from "postcss";

const read = (path) =>
  readFileSync(new URL("../" + path, import.meta.url), "utf8");
const tokensCss = read("styles/tokens.css");
const sheet = postcss.parse(tokensCss);
function tokensFor(mode) {
  const values = {};
  sheet.walkRules((rule) => {
    if (
      rule.selector === ":root" ||
      (mode === "dark" && rule.selector === ':root[data-theme="dark"]')
    )
      for (const node of rule.nodes)
        if (node.type === "decl") values[node.prop] = node.value;
  });
  return values;
}
function luminance(hex) {
  assert.match(hex, /^#[\da-f]{6}$/i);
  const c = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a, b) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

test("one coordinated theme defines only light and dark colour systems", () => {
  const roots = [];
  sheet.walkRules((rule) => {
    if (rule.selector.includes(":root")) roots.push(rule.selector);
  });
  assert.deepEqual(roots, [":root", ':root[data-theme="dark"]']);
  assert.doesNotMatch(tokensCss, /data-palette/);
  assert.match(tokensCss, /--font-display:\s*var\(--font-sans\)/);
  const hook = read("app/useWorkspaceShell.js"),
    pages = readStudyFeatures() + read("features/settings/SettingsPage.jsx"),
    controller = read("app/useWorkspaceController.js");
  assert.doesNotMatch(
    hook + pages + controller,
    /THEME_PALETTES|PALETTE_OPTIONS|setPalette|readPalette/,
  );
  assert.match(hook, /localStorage\.removeItem\("acadbud_palette_v1"\)/);
  assert.match(hook, /root\.dataset\.theme = resolved/);
  assert.match(pages, /setTheme\(key\)/);
});

test("text and status colours meet AA contrast in both display modes", () => {
  const textSurfaces = [
    "--color-bg",
    "--color-surface",
    "--color-surface-2",
    "--color-surface-raised",
    "--color-input",
  ];
  const pairs = [
    ...["--color-text", "--color-text-muted", "--color-accent"].flatMap((ink) =>
      textSurfaces.map((surface) => [ink, surface]),
    ),
    ["--color-on-action", "--color-action"],
    ["--color-on-action", "--color-action-hover"],
    ["--color-accent-ink", "--color-accent-soft"],
    ["--color-on-accent", "--color-accent"],
    ["--color-secondary-ink", "--color-secondary-soft"],
    ["--color-on-secondary", "--color-secondary"],
    ["--color-positive", "--color-positive-soft"],
    ["--color-danger", "--color-danger-soft"],
    ["--color-warning-ink", "--color-warning-soft"],
    ["--color-tertiary-ink", "--color-tertiary-soft"],
    ["--color-quaternary-ink", "--color-quaternary-soft"],
    ["--color-info-ink", "--color-info-soft"],
    ...["--color-sidebar-text", "--color-sidebar-muted"].flatMap((ink) =>
      [
        "--color-sidebar",
        "--color-sidebar-2",
        "--color-sidebar-raised",
        "--color-sidebar-selected",
      ].map((surface) => [ink, surface]),
    ),
    ["--study-panel-text", "--study-panel"],
    ["--study-panel-muted", "--study-panel"],
    ["--study-panel-action-ink", "--study-panel-action"],
  ];
  for (const mode of ["light", "dark"]) {
    const t = tokensFor(mode);
    for (const [ink, surface] of pairs)
      assert.ok(
        contrast(t[ink], t[surface]) >= 4.5,
        `${mode}: ${ink} on ${surface} = ${contrast(t[ink], t[surface]).toFixed(2)}:1`,
      );
    for (const [ink, surface] of [
      ["--color-border-strong", "--color-input"],
      ["--color-progress", "--color-track"],
    ])
      assert.ok(
        contrast(t[ink], t[surface]) >= 3,
        `${mode}: ${ink} must be distinguishable on ${surface}`,
      );
  }
});

function boot(file, savedMode, prefersDark, blocked = false) {
  const script = readFileSync(new URL(file, import.meta.url), "utf8").match(
    /<script>([\s\S]*?)<\/script>/,
  )[1];
  const saved = new Map([
    ["acadbud_theme_v2", savedMode],
    ["acadbud_palette_v1", "peach-soda"],
  ]);
  const root = {
    dataset: { theme: "light", palette: "peach-soda" },
    style: {},
    removeAttribute(name) {
      if (name === "data-palette") delete this.dataset.palette;
    },
  };
  const meta = {};
  runInNewContext(script, {
    document: { documentElement: root, querySelector: () => meta },
    localStorage: {
      getItem: (key) => {
        if (blocked) throw new Error("Storage disabled");
        return saved.get(key) || null;
      },
      removeItem: (key) => saved.delete(key),
    },
    matchMedia: () => ({ matches: prefersDark }),
  });
  return { root, saved, meta };
}

test("the application entry resolves saved and system modes before paint and discard retired palettes", () => {
  for (const file of ["../../index.html"]) {
    for (const [savedMode, dark, expected] of [
      ["light", true, "light"],
      ["dark", false, "dark"],
      ["system", true, "dark"],
      ["system", false, "light"],
      ["invalid", true, "dark"],
    ]) {
      const { root, saved, meta } = boot(file, savedMode, dark);
      assert.equal(root.dataset.theme, expected);
      assert.equal(root.style.colorScheme, expected);
      assert.equal(root.dataset.palette, undefined);
      assert.equal(saved.has("acadbud_palette_v1"), false);
      assert.equal(meta.content, tokensFor(expected)["--color-bg"]);
    }
  }
});

test("blocked browser storage still opens the readable light theme", () => {
  for (const file of ["../../index.html"])
    assert.equal(boot(file, "dark", true, true).root.dataset.theme, "light");
});
