import test from "node:test";
import assert from "node:assert/strict";
import { completePasswordRecovery } from "./passwordRecovery.js";

function harness(failure = "") {
  const calls = [];
  const step = (name) => async (...args) => { calls.push([name, ...args]); if (failure === name) throw new Error(name); };
  return {
    calls,
    args: {
      password: "replacement-private-password",
      auth: {
        getAccessToken: async () => "verified-recovery-token",
        updatePassword: step("update"), signOut: step("provider-revoke"),
        clearSession: () => calls.push(["clear"]),
      },
      bootstrap: step("bootstrap"), revokeAll: step("app-revoke"),
    },
  };
}

test("recovery revokes application sessions and globally signs out after the password update", async () => {
  const { args, calls } = harness();
  assert.deepEqual(await completePasswordRecovery(args), { applicationRevoked: true, providerRevoked: true });
  assert.deepEqual(calls.map(([name]) => name), ["update", "bootstrap", "app-revoke", "provider-revoke"]);
  assert.deepEqual(calls[0][1], { password: args.password, accessToken: "verified-recovery-token" });
  assert.deepEqual(calls[3][1], { scope: "global" });
});

test("a failed password update preserves recovery credentials for retry", async () => {
  const { args, calls } = harness("update");
  await assert.rejects(completePasswordRecovery(args), /update/);
  assert.deepEqual(calls.map(([name]) => name), ["update"]);
});

test("partial application revocation failure still attempts provider sign-out", async () => {
  const { args, calls } = harness("app-revoke");
  assert.deepEqual(await completePasswordRecovery(args), { applicationRevoked: false, providerRevoked: true });
  assert.equal(calls.at(-1)[0], "provider-revoke");
});

test("provider sign-out failure clears local recovery credentials and reports the limitation", async () => {
  const { args, calls } = harness("provider-revoke");
  assert.deepEqual(await completePasswordRecovery(args), { applicationRevoked: true, providerRevoked: false });
  assert.equal(calls.at(-1)[0], "clear");
});
