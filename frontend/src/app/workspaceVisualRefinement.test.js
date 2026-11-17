import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import postcss from "postcss";
const read = (file) =>
  readFileSync(new URL("../styles/" + file, import.meta.url), "utf8");
const foundation = postcss.parse(read("workspace-foundation.css"));
function declarations(selector) {
  let result = {};
  foundation.walkRules((rule) => {
    if (rule.selectors.includes(selector) && rule.parent.type === "root")
      for (const n of rule.nodes)
        if (n.type === "decl") result[n.prop] = n.value;
  });
  return result;
}

test("page headings, panels and metrics have separate typographic roles", () => {
  assert.ok(declarations("h1")["font-size"]);
  assert.ok(declarations(".fresh-surface")["border"]);
  assert.ok(declarations(".fresh-metric > strong")["font"]);
  assert.ok(declarations(".ab-page-heading")["border-bottom"]);
});
test("new panel surfaces and form controls consume the same semantic theme", () => {
  for (const [selector, surface] of [
    [".fresh-surface", "surface"],
    [".fresh-metric", "surface"],
    [".ab-command-search", "surface"],
    [".ab-status-notice", "raised"],
  ]) {
    const values = Object.values(declarations(selector)).join(" ");
    assert.ok(values.includes(`var(--${surface})`));
    assert.ok(values.includes("var(--line)"));
  }
});
test("only actionable controls advertise hover movement", () => {
  const css = read("workspace-foundation.css") + read("workspace-features.css");
  assert.doesNotMatch(css, /\.fresh-metric:hover\s*\{/);
  assert.match(css, /\.ab-question-collection:hover[^}]*translateY\(-2px\)/s);
  assert.match(css, /\.fresh-action:hover:not\(:disabled\)/);
});
test("light and dark displays share the approved component layer and responsive foundations", () => {
  const css = read("app.css");
  assert.doesNotMatch(css, /workspace-interface|workspace-polish/);
  assert.match(read("workspace-foundation.css"), /@media \(max-width: 760px\)/);
  assert.match(read("workspace-features.css"), /@media \(max-width: 1080px\)/);
  assert.match(read("tokens.css"), /:root\[data-theme="dark"\]/);
});
