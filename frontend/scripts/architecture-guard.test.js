import assert from "node:assert/strict";
import test from "node:test";
import { inspectArchitecture } from "./architecture-guard.mjs";

test("architecture guard accepts shared styles and lazy feature modules in the resolved graph", () => {
  assert.deepEqual(inspectArchitecture({
    sourceFiles: ["/app/src/main.jsx", "/app/src/page.jsx", "/app/src/shared.css"],
    modules: ["/app/src/main.jsx", "/app/src/page.jsx", "/app/src/shared.css", "/app/node_modules/react/index.js"],
    edges: { "/app/src/main.jsx": ["/app/src/page.jsx", "/app/src/shared.css"], "/app/src/page.jsx": ["/app/src/shared.css"] },
    dependencies: ["react"],
  }), { orphaned: [], unusedDependencies: [], cycles: [] });
});

test("architecture guard reports abandoned source, unused direct dependencies and import cycles", () => {
  const result = inspectArchitecture({
    sourceFiles: ["/app/src/main.jsx", "/app/src/retired.jsx"],
    modules: ["/app/src/main.jsx", "/app/node_modules/react/index.js"],
    edges: { a: ["b"], b: ["a"] },
    dependencies: ["react", "retired-ui"],
  });
  assert.deepEqual(result.orphaned, ["/app/src/retired.jsx"]);
  assert.deepEqual(result.unusedDependencies, ["retired-ui"]);
  assert.deepEqual(result.cycles, [["a", "b", "a"]]);
});
