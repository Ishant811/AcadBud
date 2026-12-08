import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../..", import.meta.url));

test("the release command keeps lint, tests and build sequential", () => {
  const manifest = JSON.parse(readFileSync(path.join(root, "frontend/package.json"), "utf8"));
  assert.equal(manifest.scripts["verify:release"], "npm run lint && npm test && npm run build");
});

test("maintained documentation has no broken local Markdown links", () => {
  for (const name of ["README.md", "docs/devs.md"]) {
    const documentPath = path.join(root, name);
    const markdown = readFileSync(documentPath, "utf8");
    for (const [, target] of markdown.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      if (/^(?:https?:|mailto:|#)/.test(target)) continue;
      const file = path.resolve(path.dirname(documentPath), decodeURIComponent(target.split("#")[0]));
      assert.ok(existsSync(file), `${name}: missing link target ${target}`);
    }
  }
});
