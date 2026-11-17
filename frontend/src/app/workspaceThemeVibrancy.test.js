import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import postcss from "postcss";
const read = (file) =>
  readFileSync(new URL("../" + file, import.meta.url), "utf8");

test("each mode has distinct canvas, card, raised, selection and semantic status colours", () => {
  const css = postcss.parse(read("styles/tokens.css"));
  const base = {};
  css.walkRules((rule) => {
    if (!rule.selector.includes(":root")) return;
    const values = rule.selector === ":root" ? base : { ...base };
    for (const node of rule.nodes)
      if (node.type === "decl") values[node.prop] = node.value;
    assert.equal(
      new Set([
        values["--color-bg"],
        values["--color-surface"],
        values["--color-surface-raised"],
      ]).size,
      3,
    );
    assert.equal(
      new Set([
        values["--color-accent-soft"],
        values["--color-positive-soft"],
        values["--color-warning-soft"],
        values["--color-danger-soft"],
      ]).size,
      4,
    );
  });
});

test("the active sheets consume the shared theme without alternate palette overrides", () => {
  const css =
    read("styles/workspace-foundation.css") +
    read("styles/workspace-design.css") +
    read("styles/workspace-features.css");
  assert.match(css, /var\(--surface\)/);
  assert.match(css, /var\(--raised\)/);
  assert.match(css, /var\(--progress-fill\)/);
  assert.doesNotMatch(css, /data-palette|\.ab-palette-/);
  assert.doesNotMatch(
    read("styles/app.css"),
    /workspace-polish|workspace-interface/,
  );
});
