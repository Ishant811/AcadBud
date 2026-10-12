import test from "node:test";
import assert from "node:assert/strict";
import { createAuthApi } from "./auth.js";

test("Supabase bootstrap forwards legacy proof and invitation token without inventing fields", async () => {
  let captured;
  const api = createAuthApi(async (path, options) => {
    captured = { path, options };
    return { id: 7 };
  });

  const result = await api.bootstrapSupabaseIdentity("access-token", "old-password", "invitation-token");
  assert.deepEqual(result, { id: 7 });
  assert.equal(captured.path, "/auth/supabase/bootstrap");
  assert.equal(captured.options.method, "POST");
  assert.equal(captured.options.headers.Authorization, "Bearer access-token");
  assert.deepEqual(JSON.parse(captured.options.body), {
    legacy_password: "old-password",
    invitation_token: "invitation-token",
  });
});

test("Supabase bootstrap omits absent optional credentials", async () => {
  let captured;
  const api = createAuthApi(async (path, options) => { captured = { path, options }; return {}; });
  await api.bootstrapSupabaseIdentity("access-token");
  assert.deepEqual(JSON.parse(captured.options.body), {});
});
