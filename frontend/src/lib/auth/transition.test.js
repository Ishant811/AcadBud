import test from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { isSupabaseSessionToken, signInDuringUpgrade } from "./transition.js";
import { createSupabaseAuthClient } from "./supabaseAuthClient.js";

const url = "https://test.example.supabase.co";
const token = (claims) => `header.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.signature`;

test("refresh routing distinguishes existing legacy sessions from provider sessions", () => {
  assert.equal(isSupabaseSessionToken(token({ iss: `${url}/auth/v1` }), url), true);
  assert.equal(isSupabaseSessionToken(token({ iss: `${url}/auth/v1` }), `${url}/`), true);
  for (const value of [token({ sub: "1" }), token({ iss: "https://other.example/auth/v1" }), "broken", null, "x".repeat(8193)]) {
    assert.equal(isSupabaseSessionToken(value, url), false);
  }
  assert.equal(isSupabaseSessionToken(token({ iss: `${url}/auth/v1` }), ""), false);
});

function harness(error) {
  const calls = [];
  return {
    calls,
    args: {
      email: "existing@example.com", password: "private-fixture-password",
      allowLegacy: true,
      auth: {
        signInWithPassword: async () => { calls.push("provider"); if (error) throw error; return { access_token: "fixture-provider-token" }; },
        clearSession: () => calls.push("clear"),
      },
      legacySignIn: async (credentials) => { calls.push("legacy"); assert.deepEqual(credentials, { email: "existing@example.com", password: "private-fixture-password" }); },
    },
  };
}

test("provider success never calls the legacy password endpoint", async () => {
  const { args, calls } = harness();
  assert.deepEqual(await signInDuringUpgrade(args), { provider: "supabase", session: { access_token: "fixture-provider-token" } });
  assert.deepEqual(calls, ["provider"]);
});

test("known sign-in errors can use the explicitly enabled legacy bridge", async () => {
  for (const code of ["invalid_credentials", "email_not_confirmed"]) {
    const { args, calls } = harness({ status: 400, code });
    assert.deepEqual(await signInDuringUpgrade(args), { provider: "legacy" });
    assert.deepEqual(calls, ["provider", "legacy", "clear"]);
  }
});

test("legacy bridge is disabled by default", async () => {
  const error = { status: 400, code: "invalid_credentials" };
  const { args, calls } = harness(error);
  delete args.allowLegacy;
  await assert.rejects(signInDuringUpgrade(args), (received) => received === error);
  assert.deepEqual(calls, ["provider"]);
});

test("CAPTCHA, throttling, outage and unrecognized failures cannot select legacy login", async () => {
  for (const error of [
    { status: 429, code: "invalid_credentials" },
    { status: 500, code: "invalid_credentials" },
    { status: 400, code: "captcha_failed" },
    { status: 0, code: "network_error" },
    { status: 400, code: "email_not_verified" },
    new Error("unrecognized failure"),
  ]) {
    const { args, calls } = harness(error);
    await assert.rejects(signInDuringUpgrade(args), (received) => received === error);
    assert.deepEqual(calls, ["provider"]);
  }
});

test("a linked-account denial cannot turn into a successful legacy sign-in", async () => {
  const error = { status: 400, code: "invalid_credentials" };
  const { args, calls } = harness(error);
  args.legacySignIn = async () => { calls.push("legacy-denied"); throw { status: 401 }; };
  await assert.rejects(signInDuringUpgrade(args), (received) => received === error);
  assert.deepEqual(calls, ["provider", "legacy-denied"]);
});

test("disabled backend legacy authentication reports the failure without clearing provider state", async () => {
  const { args, calls } = harness({ status: 400, code: "invalid_credentials" });
  const gone = { status: 410 };
  args.legacySignIn = async () => { throw gone; };
  await assert.rejects(signInDuringUpgrade(args), (received) => received === gone);
  assert.deepEqual(calls, ["provider"]);
});

test("real REST error mapping forwards only a known provider login error to the bridge", async () => {
  let attempts = 0;
  const auth = createSupabaseAuthClient({ url, publishableKey: "sb_publishable_fixture", storage: null,
    fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ code: "invalid_credentials", msg: "Invalid login credentials" }) }),
  });
  const result = await signInDuringUpgrade({ auth, allowLegacy: true,
    legacySignIn: async () => { attempts++; }, email: "existing@example.com", password: "fixture-password",
  });
  assert.deepEqual(result, { provider: "legacy" });
  assert.equal(attempts, 1);
});
