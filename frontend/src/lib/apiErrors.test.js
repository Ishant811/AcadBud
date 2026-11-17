import test from "node:test";
import assert from "node:assert/strict";
import { ApiError, extractFieldErrors, explainError } from "./apiErrors.js";
test("validation errors retain field locations without retaining submitted input", () => {
  const body = {
    detail: [
      {
        loc: ["body", "full_name"],
        msg: "Use at least two characters",
        input: "private value",
      },
      { loc: ["body", "items", 0, "title"], msg: "Required" },
      { loc: ["query", "page"], msg: "Invalid page" },
    ],
  };
  const error = new ApiError(body, 422);
  assert.ok(error instanceof Error);
  assert.equal(error.status, 422);
  assert.deepEqual(error.fieldErrors, {
    full_name: "Use at least two characters",
    "items.0.title": "Required",
  });
  assert.doesNotMatch(JSON.stringify(error), /private value/);
});
test("malformed and unsafe field paths are ignored and first field error wins", () => {
  assert.deepEqual(
    extractFieldErrors({
      detail: [
        null,
        {},
        { loc: ["body", "__proto__", "bad"], msg: "bad" },
        { loc: ["body", "name"], msg: "First" },
        { loc: ["body", "name"], msg: "Second" },
      ],
    }),
    { name: "First" },
  );
  assert.equal(explainError({ detail: [null, {}] }, "Try again"), "Try again");
  assert.equal(
    new ApiError({ detail: "Permission denied" }, 403).message,
    "Permission denied",
  );
});

test("structured import failures expose their actionable summary", () => {
  assert.equal(
    new ApiError(
      {
        detail: {
          message: "Package changed since preview; validate it again",
          errors: [],
        },
      },
      422,
    ).message,
    "Package changed since preview; validate it again",
  );
});
