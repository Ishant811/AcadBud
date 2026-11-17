import assert from "node:assert/strict";
import test from "node:test";
import { parseMatrixPreview } from "./questionPreview.js";

test("matrix preview accepts a rectangular JSON matrix", () => {
  assert.deepEqual(parseMatrixPreview('[["x^2", "y"], ["1", "2"]]'), {
    rows: [["x^2", "y"], ["1", "2"]],
    error: "",
  });
});

test("matrix preview gives a readable message for malformed JSON", () => {
  assert.deepEqual(parseMatrixPreview("[[1, 2], [3,"), {
    rows: null,
    error: "enter valid JSON containing an array of rows.",
  });
});

test("matrix preview rejects empty, non-row, and jagged matrices", () => {
  assert.match(parseMatrixPreview("[]").error, /non-empty array/);
  assert.match(parseMatrixPreview('["not a row"]').error, /each row/);
  assert.match(parseMatrixPreview("[[1, 2], [3]]").error, /same number of columns/);
});
