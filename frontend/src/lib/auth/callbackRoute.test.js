import test from "node:test";
import assert from "node:assert/strict";
import { hasSupabaseTokenHashCallback } from "./callbackRoute.js";

test("recognizes supported Supabase email and recovery token-hash callbacks", () => {
  assert.equal(hasSupabaseTokenHashCallback("?token_hash=abc&type=email"), true);
  assert.equal(hasSupabaseTokenHashCallback("?token_hash=abc&type=signup"), true);
  assert.equal(hasSupabaseTokenHashCallback("?token_hash=abc&type=recovery"), true);
});

test("does not treat incomplete or unsupported query strings as auth callbacks", () => {
  assert.equal(hasSupabaseTokenHashCallback("?type=email"), false);
  assert.equal(hasSupabaseTokenHashCallback("?token_hash=abc"), false);
  assert.equal(hasSupabaseTokenHashCallback("?token_hash=abc&type=invite"), false);
  assert.equal(hasSupabaseTokenHashCallback("?token_hash=%20&type=email"), false);
  assert.equal(hasSupabaseTokenHashCallback(""), false);
});
