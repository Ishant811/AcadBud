import assert from "node:assert/strict";
import test from "node:test";
import { readSessionValue, removeSessionValue, writeSessionValue } from "./sessionStorage.js";

function makeStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
}

test("session storage helpers read, write, and remove values when storage is available", () => {
  const storage = makeStorage();
  assert.equal(readSessionValue("token", "", storage), "");
  assert.equal(writeSessionValue("token", 123, storage), true);
  assert.equal(readSessionValue("token", "", storage), "123");
  assert.equal(removeSessionValue("token", storage), true);
  assert.equal(readSessionValue("token", "fallback", storage), "fallback");
});

test("blocked session storage safely falls back without throwing", () => {
  const blocked = {
    getItem() { throw new Error("SecurityError"); },
    setItem() { throw new Error("QuotaExceededError"); },
    removeItem() { throw new Error("SecurityError"); },
  };
  assert.equal(readSessionValue("token", "", blocked), "");
  assert.equal(writeSessionValue("token", "secret", blocked), false);
  assert.equal(removeSessionValue("token", blocked), false);
  assert.equal(readSessionValue("token", "fallback", null), "fallback");
});

test("writes and removals report unavailable storage rather than throwing", () => {
  assert.equal(writeSessionValue("token", "value", null), false);
  assert.equal(removeSessionValue("token", null), false);
});
