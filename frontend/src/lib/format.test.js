import assert from "node:assert/strict";
import test from "node:test";
import { localDateKey } from "./format.js";

test("local date keys are stable ISO values built from local calendar parts", () => {
  assert.equal(localDateKey(new Date(2026, 9, 20, 23, 59, 59)), "2026-10-20");
  assert.equal(localDateKey(new Date(2026, 0, 5, 0, 0, 0)), "2026-01-05");
});

test("invalid date values do not produce an accidental date input value", () => {
  assert.equal(localDateKey(new Date(Number.NaN)), "");
  assert.equal(localDateKey(null), "");
});
