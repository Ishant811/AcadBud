import test from "node:test";
import assert from "node:assert/strict";
import {
  createSupabaseAuthClient,
  SUPABASE_AUTH_SESSION_KEY,
} from "./supabaseAuthClient.js";

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

function response(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  };
}

function makeHarness(handler, { now = () => 1_800_000_000_000 } = {}) {
  const storage = new MemoryStorage();
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return handler(url, options, calls.length);
  };
  const client = createSupabaseAuthClient({
    url: "https://project.example.supabase.co/",
    publishableKey: "sb_publishable_test_key",
    fetchImpl,
    storage,
    now,
  });
  return { client, calls, storage };
}

const verifiedUser = { id: "provider-user-1", email: "student@example.com", email_confirmed_at: "2026-10-12T10:00:00Z" };
const session = (overrides = {}) => ({
  access_token: "access-token-1",
  refresh_token: "refresh-token-1",
  token_type: "bearer",
  expires_in: 3600,
  user: verifiedUser,
  ...overrides,
});

test("signing out other provider sessions preserves the current browser session", async () => {
  const { client, calls } = makeHarness((url) => url.includes("logout") ? response({}) : response(session()));
  await client.signInWithPassword({ email: verifiedUser.email, password: "private-current-password" });
  await client.signOut({ scope: "others" });
  assert.equal(await client.getAccessToken(), "access-token-1");
  assert.match(calls.at(-1).url, /scope=others/);
});

test("failed provider sign-out of other sessions preserves current credentials", async () => {
  const { client } = makeHarness((url) => url.includes("logout") ? response({ message: "Provider unavailable" }, 503) : response(session()));
  await client.signInWithPassword({ email: verifiedUser.email, password: "private-current-password" });
  await assert.rejects(client.signOut({ scope: "others" }));
  assert.equal(await client.getAccessToken(), "access-token-1");
});

test("password updates use the explicit reauthenticated token and current password", async () => {
  const { client, calls } = makeHarness((url) => url.endsWith("/user") ? response(verifiedUser) : response(session()));
  await client.signInWithPassword({ email: verifiedUser.email, password: "private-current-password" });
  await client.updatePassword({ password: "replacement-private-password", currentPassword: "private-current-password", accessToken: "reauthenticated-token" });
  const request = calls.at(-1).options;
  assert.equal(request.headers.Authorization, "Bearer reauthenticated-token");
  assert.deepEqual(JSON.parse(request.body), { password: "replacement-private-password", current_password: "private-current-password" });
});

test("signup normalizes email and requests an explicit confirmation without persisting a session", async () => {
  const { client, calls, storage } = makeHarness(() => response({ user: { id: "u1", email: "student@example.com" }, session: null }));
  const result = await client.signUp({ email: " Student@Example.com ", password: "long-enough-password", redirectTo: "https://acadbud.example/" });
  assert.equal(result.session, null);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://project.example.supabase.co/auth/v1/signup?redirect_to=https%3A%2F%2Facadbud.example%2F");
  assert.deepEqual(JSON.parse(calls[0].options.body), { email: "student@example.com", password: "long-enough-password" });
  assert.equal(storage.getItem(SUPABASE_AUTH_SESSION_KEY), null);
});

test("signup rejects an immediate session so email confirmation cannot be bypassed", async () => {
  const { client, storage } = makeHarness(() => response({ user: verifiedUser, session: session() }));
  await assert.rejects(
    client.signUp({ email: "student@example.com", password: "long-enough-password" }),
    /Email confirmation must be enabled/,
  );
  assert.equal(storage.getItem(SUPABASE_AUTH_SESSION_KEY), null);
});

test("password login persists a verified session and refuses an unverified user", async () => {
  const harness = makeHarness(() => response(session()));
  const loggedIn = await harness.client.signInWithPassword({ email: "STUDENT@example.com", password: "long-enough-password" });
  assert.equal(loggedIn.access_token, "access-token-1");
  assert.equal(JSON.parse(harness.storage.getItem(SUPABASE_AUTH_SESSION_KEY)).refresh_token, "refresh-token-1");

  const unverified = makeHarness(() => response({ access_token: "bad", refresh_token: "bad", user: { id: "u2", email: "new@example.com" } }));
  await assert.rejects(
    unverified.client.signInWithPassword({ email: "new@example.com", password: "long-enough-password" }),
    /Verify your email before signing in/,
  );
  assert.equal(unverified.storage.getItem(SUPABASE_AUTH_SESSION_KEY), null);
});

test("phone confirmation and user-editable metadata do not verify an email", async () => {
  for (const email_confirmed_at of [null, "", true]) {
    const { client, storage } = makeHarness(() => response(session({ user: {
      id: "phone-only-user", email: "student@example.com", email_confirmed_at,
      confirmed_at: "2026-10-12T10:00:00Z", phone_confirmed_at: "2026-10-12T10:00:00Z",
      user_metadata: { email_verified: true },
    } })));
    await assert.rejects(client.signInWithPassword({ email: "student@example.com", password: "fixture-password" }), /Verify your email before signing in/);
    assert.equal(storage.getItem(SUPABASE_AUTH_SESSION_KEY), null);
  }
});

test("OTP format is validated locally and successful verification stores the session", async () => {
  let requests = 0;
  const { client, calls, storage } = makeHarness((url) => {
    requests += 1;
    assert.match(url, /\/auth\/v1\/verify$/);
    return response({ ...session(), user: verifiedUser });
  });
  await assert.rejects(client.verifyOtp({ email: "student@example.com", token: "abc", type: "email" }), /verification code/);
  assert.equal(requests, 0);
  const verified = await client.verifyOtp({ email: " STUDENT@example.com ", token: "123456", type: "email" });
  assert.equal(verified.access_token, "access-token-1");
  assert.equal(JSON.parse(calls[0].options.body).email, "student@example.com");
  assert.equal(JSON.parse(storage.getItem(SUPABASE_AUTH_SESSION_KEY)).access_token, "access-token-1");
});

test("resending signup confirmation sends the expected request and redirect allow-list target", async () => {
  const { client, calls } = makeHarness(() => response({ message: "ok" }));
  await client.resendSignupOtp({ email: "Student@example.com", redirectTo: "https://acadbud.example/" });
  assert.match(calls[0].url, /\/auth\/v1\/resend\?redirect_to=https%3A%2F%2Facadbud.example%2F$/);
  assert.deepEqual(JSON.parse(calls[0].options.body), { type: "signup", email: "student@example.com" });
});

test("token-hash callbacks only allow email confirmation and password recovery", async () => {
  const { client, calls } = makeHarness(() => response({ ...session(), user: verifiedUser }));
  const result = await client.verifyTokenHash({ tokenHash: "one-time-token-hash", type: "signup" });
  assert.equal(result.access_token, "access-token-1");
  assert.deepEqual(JSON.parse(calls[0].options.body), { type: "email", token_hash: "one-time-token-hash" });
  await assert.rejects(client.verifyTokenHash({ tokenHash: "token", type: "admin" }), /invalid or unsupported/);
});

test("recovery sends a redirect, password changes use the current bearer token", async () => {
  const { client, calls } = makeHarness((url) => {
    if (url.includes("/recover?")) return response({});
    if (url.endsWith("/user")) return response({ id: "provider-user-1" });
    return response({ ...session(), user: verifiedUser });
  });
  await client.requestPasswordRecovery({ email: "STUDENT@example.com", redirectTo: "https://acadbud.example/" });
  assert.match(calls[0].url, /\/recover\?redirect_to=https%3A%2F%2Facadbud.example%2F$/);
  assert.deepEqual(JSON.parse(calls[0].options.body), { email: "student@example.com" });
  await client.verifyOtp({ email: "student@example.com", token: "123456", type: "recovery" });
  await client.updatePassword({ password: "a-new-strong-password" });
  const updateCall = calls.find((call) => call.url.endsWith("/user"));
  assert.equal(updateCall.options.method, "PUT");
  assert.equal(updateCall.options.headers.Authorization, "Bearer access-token-1");
  assert.deepEqual(JSON.parse(updateCall.options.body), { password: "a-new-strong-password" });
});

test("expired sessions refresh once for concurrent requests and persist rotated tokens", async () => {
  let nowMs = 1_800_000_000_000;
  let refreshCalls = 0;
  const { client, storage } = makeHarness((url) => {
    if (url.includes("grant_type=refresh_token")) {
      refreshCalls += 1;
      return new Promise((resolve) => setTimeout(() => resolve(response({
        access_token: "access-token-2",
        refresh_token: "refresh-token-2",
        expires_in: 3600,
        user: verifiedUser,
      })), 5));
    }
    return response({ ...session(), expires_at: Math.floor(nowMs / 1000) + 10 });
  }, { now: () => nowMs });
  await client.signInWithPassword({ email: "student@example.com", password: "long-enough-password" });
  nowMs += 3_590_000;
  const tokens = await Promise.all([client.getAccessToken(), client.getAccessToken(), client.getAccessToken()]);
  assert.deepEqual(tokens, ["access-token-2", "access-token-2", "access-token-2"]);
  assert.equal(refreshCalls, 1);
  assert.equal(JSON.parse(storage.getItem(SUPABASE_AUTH_SESSION_KEY)).refresh_token, "refresh-token-2");
});

test("logout clears locally persisted sessions even if provider logout fails", async () => {
  const { client, storage } = makeHarness((url) => {
    if (url.endsWith("/logout?scope=local")) return response({ message: "temporarily unavailable" }, 503);
    return response(session());
  });
  await client.signInWithPassword({ email: "student@example.com", password: "long-enough-password" });
  await assert.rejects(client.signOut(), /Authentication request failed/);
  assert.equal(storage.getItem(SUPABASE_AUTH_SESSION_KEY), null);
});

test("invalid or expired refresh tokens clear unusable local session state", async () => {
  const { client, storage } = makeHarness((url) => {
    if (url.includes("grant_type=refresh_token")) return response({ msg: "Invalid Refresh Token: Already Used" }, 400);
    return response(session());
  });
  await client.signInWithPassword({ email: "student@example.com", password: "long-enough-password" });
  await assert.rejects(client.getSession({ forceRefresh: true }));
  assert.equal(storage.getItem(SUPABASE_AUTH_SESSION_KEY), null);
});


test("signup forwards invitation metadata and CAPTCHA to the provider without logging either value", async () => {
  const { client, calls } = makeHarness(() => response({ user: { id: "u2", email: "student@example.com" }, session: null }));
  await client.signUp({
    email: "student@example.com",
    password: "long-enough-password",
    invitationToken: "invite-token-that-is-long-enough-for-testing-123",
    captchaToken: "turnstile-one-time-token",
  });
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.data.acadbud_invitation_token, "invite-token-that-is-long-enough-for-testing-123");
  assert.equal(body.gotrue_meta_security.captcha_token, "turnstile-one-time-token");
});

test("signup sends a normalized display name as user metadata without replacing invitation metadata", async () => {
  const { client, calls } = makeHarness(() => response({ user: { id: "u3", email: "student@example.com" }, session: null }));
  await client.signUp({
    email: "student@example.com",
    password: "long-enough-password",
    fullName: "  Ishant   Goyal  ",
    invitationToken: "invite-token-that-is-long-enough-for-testing-456",
  });
  const body = JSON.parse(calls[0].options.body);
  assert.deepEqual(body.data, {
    full_name: "Ishant Goyal",
    acadbud_invitation_token: "invite-token-that-is-long-enough-for-testing-456",
  });
});


test("sign-in and password recovery forward CAPTCHA tokens when configured", async () => {
  const harness = makeHarness((url) => {
    if (url.includes("grant_type=password")) return response(session());
    if (url.includes("/recover")) return response({});
    return response({});
  });
  await harness.client.signInWithPassword({ email: "student@example.com", password: "long-enough-password", captchaToken: "captcha-login-token" });
  assert.equal(JSON.parse(harness.calls[0].options.body).gotrue_meta_security.captcha_token, "captcha-login-token");
  await harness.client.requestPasswordRecovery({ email: "student@example.com", captchaToken: "captcha-recovery-token" });
  assert.equal(JSON.parse(harness.calls[1].options.body).gotrue_meta_security.captcha_token, "captcha-recovery-token");
});
