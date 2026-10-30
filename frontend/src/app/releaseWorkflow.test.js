import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const appDir = resolve(fileURLToPath(new URL(".", import.meta.url)));
const root = resolve(appDir, "../../..");
const packageJson = JSON.parse(readFileSync(resolve(root, "frontend/package.json"), "utf8"));
const readme = readFileSync(resolve(root, "README.md"), "utf8");

test("release gate runs lint, frontend tests and production build in sequence", () => {
  assert.equal(packageJson.scripts["verify:release"], "npm run lint && npm test && npm run build");
  assert.match(readme, /npm run verify:release/);
  assert.match(readme, /A green source-test run alone is not a release pass/);
});

test("release guidance requires an engine-matched disposable migration rehearsal and staging smoke checks", () => {
  assert.match(readme, /disposable database of the same engine\/version as the target/);
  assert.match(readme, /staging smoke checklist/);
  assert.match(readme, /Never point a local migration rehearsal at production data/);
});
