/**
 * Small, isolated Supabase Auth REST adapter.
 *
 * The app talks to Supabase Auth only through this module so it can later be
 * replaced with @supabase/supabase-js without coupling UI or workspace code to
 * provider endpoints. Never pass a service-role key to this client.
 */
const SESSION_KEY = "acadbud_supabase_auth_session";
const SESSION_REFRESH_BUFFER_SECONDS = 60;

export class SupabaseAuthClientError extends Error {
  constructor(message, { status = 0, code = "auth_error" } = {}) {
    super(message);
    this.name = "SupabaseAuthClientError";
    this.status = status;
    this.code = code;
  }
}

function browserSessionStorage() {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function isEmailVerified(user) {
  return Boolean(
    user && typeof user.email_confirmed_at === "string" && user.email_confirmed_at.trim(),
  );
}

function normalizeSession(session, nowMs) {
  if (!session || typeof session.access_token !== "string" || !session.access_token) {
    throw new SupabaseAuthClientError("Supabase did not return a valid session.", {
      code: "invalid_session",
    });
  }
  const nowSeconds = Math.floor(nowMs / 1000);
  const expiresAt = Number(session.expires_at) ||
    nowSeconds + (Number(session.expires_in) || 3600);
  return {
    ...session,
    expires_at: expiresAt,
    expires_in: Math.max(0, expiresAt - nowSeconds),
  };
}

function responseMessage(payload, status) {
  const raw = payload?.msg || payload?.message || payload?.error_description || payload?.error;
  const value = typeof raw === "string" ? raw : "";
  const lower = value.toLowerCase();
  if (status === 429 || lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Too many attempts. Please wait a little before trying again.";
  }
  if (lower.includes("invalid login credentials") || lower.includes("invalid email or password")) {
    return "Invalid email or password.";
  }
  if (lower.includes("email not confirmed") || lower.includes("email not verified")) {
    return "Verify your email before signing in. You can request a new verification code.";
  }
  if (lower.includes("otp expired") || lower.includes("token has expired")) {
    return "That code has expired. Request a new code and try again.";
  }
  if (lower.includes("invalid otp") || lower.includes("token is invalid") || lower.includes("invalid token")) {
    return "That code or link is invalid. Check it and try again.";
  }
  if (lower.includes("password should be at least") || lower.includes("password is too short")) {
    return "Choose a longer password that meets the password requirements.";
  }
  if (lower.includes("user already registered") || lower.includes("already been registered")) {
    return "Could not create the account. If you already have an account, sign in or use password recovery.";
  }
  // Provider error bodies may include implementation details or account state.
  // Keep unrecognized errors generic to reduce leakage and enumeration.
  return `Authentication request failed (${status || "network"}). Please try again.`;
}

export function createSupabaseAuthClient({
  url,
  publishableKey,
  fetchImpl = (...args) => fetch(...args),
  storage = browserSessionStorage(),
  now = () => Date.now(),
} = {}) {
  const baseUrl = String(url || "").trim().replace(/\/+$/, "");
  const apiKey = String(publishableKey || "").trim();
  let refreshInFlight = null;

  function assertConfigured() {
    if (!baseUrl || !apiKey) {
      throw new SupabaseAuthClientError(
        "Supabase Auth is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then restart the frontend.",
        { code: "not_configured" },
      );
    }
  }

  async function request(path, { method = "POST", body, accessToken, query = "" } = {}) {
    assertConfigured();
    const headers = {
      apikey: apiKey,
      Accept: "application/json",
    };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    let response;
    try {
      response = await fetchImpl(`${baseUrl}/auth/v1/${path}${query}`, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch {
      throw new SupabaseAuthClientError(
        "Could not reach the authentication service. Check your connection and try again.",
        { code: "network_error" },
      );
    }

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new SupabaseAuthClientError(responseMessage(payload, response.status), {
        status: response.status,
        code: typeof payload?.code === "string" ? payload.code : "auth_request_failed",
      });
    }
    return payload;
  }

  function readSession() {
    if (!storage) return null;
    try {
      const raw = storage.getItem(SESSION_KEY);
      if (!raw) return null;
      const session = JSON.parse(raw);
      if (!session || typeof session.access_token !== "string") return null;
      return session;
    } catch {
      return null;
    }
  }

  function saveSession(session) {
    const normalized = normalizeSession(session, now());
    if (storage) {
      try {
        storage.setItem(SESSION_KEY, JSON.stringify(normalized));
      } catch {
        throw new SupabaseAuthClientError(
          "Your browser could not save the authentication session. Check browser storage settings and try again.",
          { code: "session_storage_failed" },
        );
      }
    }
    return normalized;
  }

  function clearSession() {
    if (!storage) return;
    try {
      storage.removeItem(SESSION_KEY);
    } catch {
      // Clearing local credentials must remain best-effort in restricted browsers.
    }
  }

  async function signUp({ email, password, fullName, redirectTo, invitationToken, captchaToken }) {
    const normalizedEmail = normalizeEmail(email);
    const payload = { email: normalizedEmail, password };
    // Display name is ordinary user metadata; the invitation bearer is transient
    // provisioning metadata checked by the server-side hook and cleared after use.
    const userMetadata = {};
    const normalizedName = String(fullName || "").trim().replace(/\s+/g, " ").slice(0, 120);
    if (normalizedName) userMetadata.full_name = normalizedName;
    if (invitationToken) userMetadata.acadbud_invitation_token = String(invitationToken).trim();
    if (Object.keys(userMetadata).length) payload.data = userMetadata;
    if (captchaToken) payload.gotrue_meta_security = { captcha_token: String(captchaToken).trim() };
    const query = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : "";
    const result = await request("signup", { body: payload, query });

    // This flow requires an explicit verification step. Even if an auto-confirm
    // setup happens to mark an email as verified, don't let a signup response
    // skip AcadBud's configured OTP/confirmation UX.
    if (result.session) {
      clearSession();
      throw new SupabaseAuthClientError(
        "Email confirmation must be enabled in Supabase Auth. The signup endpoint returned a session before the explicit verification step.",
        { code: "email_confirmation_required" },
      );
    }
    return result;
  }

  async function signInWithPassword({ email, password, captchaToken }) {
    const body = { email: normalizeEmail(email), password };
    if (captchaToken) body.gotrue_meta_security = { captcha_token: String(captchaToken).trim() };
    const result = await request("token", {
      query: "?grant_type=password",
      body,
    });
    if (!isEmailVerified(result.user)) {
      clearSession();
      throw new SupabaseAuthClientError(
        "Verify your email before signing in. You can request a new verification code.",
        { code: "email_not_verified" },
      );
    }
    const session = saveSession(result);
    return { ...result, ...session };
  }

  async function verifyOtp({ email, token, type = "email" }) {
    if (!/^[0-9]{6,8}$/.test(String(token || "").trim())) {
      throw new SupabaseAuthClientError("Enter the verification code from your email.", {
        code: "invalid_otp_format",
      });
    }
    if (!new Set(["email", "recovery"]).has(type)) {
      throw new SupabaseAuthClientError("Unsupported email verification type.", {
        code: "invalid_verification_type",
      });
    }
    const result = await request("verify", {
      body: { type, email: normalizeEmail(email), token: String(token).trim() },
    });
    if (type === "email" && !isEmailVerified(result.user)) {
      clearSession();
      throw new SupabaseAuthClientError("Supabase did not confirm this email address.", {
        code: "email_not_verified",
      });
    }
    if (!result.access_token || !result.refresh_token) {
      throw new SupabaseAuthClientError("Verification succeeded but no session was returned. Please sign in.", {
        code: "session_missing",
      });
    }
    const session = saveSession(result);
    return { ...result, ...session };
  }

  async function verifyTokenHash({ tokenHash, type }) {
    const normalizedType = type === "signup" ? "email" : type;
    if (!String(tokenHash || "").trim() || !new Set(["email", "recovery"]).has(normalizedType)) {
      throw new SupabaseAuthClientError("This email link is invalid or unsupported.", {
        code: "invalid_token_hash",
      });
    }
    const result = await request("verify", {
      body: { type: normalizedType, token_hash: String(tokenHash).trim() },
    });
    if (normalizedType === "email" && !isEmailVerified(result.user)) {
      throw new SupabaseAuthClientError("Supabase did not confirm this email address.", {
        code: "email_not_verified",
      });
    }
    if (!result.access_token || !result.refresh_token) {
      throw new SupabaseAuthClientError("This link did not create a session. Please try again.", {
        code: "session_missing",
      });
    }
    const session = saveSession(result);
    return { ...result, ...session };
  }

  async function resendSignupOtp({ email, redirectTo }) {
    const body = { type: "signup", email: normalizeEmail(email) };
    const query = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : "";
    return request("resend", { body, query });
  }

  async function requestPasswordRecovery({ email, redirectTo, captchaToken }) {
    const body = { email: normalizeEmail(email) };
    if (captchaToken) body.gotrue_meta_security = { captcha_token: String(captchaToken).trim() };
    const query = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : "";
    // The UI always shows a generic success message to reduce email enumeration.
    return request("recover", { body, query });
  }

  async function updatePassword({ password, accessToken, currentPassword }) {
    const token = accessToken || await getAccessToken();
    if (!token) {
      throw new SupabaseAuthClientError("Your recovery session has expired. Request a new password-reset email.", {
        code: "session_expired",
      });
    }
    return request("user", { method: "PUT", body: { password, ...(currentPassword ? { current_password: currentPassword } : {}) }, accessToken: token });
  }

  async function performRefresh() {
    const current = readSession();
    if (!current?.refresh_token) {
      clearSession();
      return null;
    }
    try {
      const result = await request("token", {
        query: "?grant_type=refresh_token",
        body: { refresh_token: current.refresh_token },
      });
      return saveSession(result);
    } catch (error) {
      if (error instanceof SupabaseAuthClientError && error.status >= 400 && error.status < 500) {
        clearSession();
      }
      throw error;
    }
  }

  async function refreshSession() {
    if (!refreshInFlight) {
      refreshInFlight = performRefresh().finally(() => {
        refreshInFlight = null;
      });
    }
    return refreshInFlight;
  }

  async function getSession({ forceRefresh = false } = {}) {
    const session = readSession();
    if (!session) return null;
    const nowSeconds = Math.floor(now() / 1000);
    if (forceRefresh || Number(session.expires_at || 0) <= nowSeconds + SESSION_REFRESH_BUFFER_SECONDS) {
      return refreshSession();
    }
    return session;
  }

  async function getAccessToken() {
    const session = await getSession();
    return session?.access_token || null;
  }

  async function signOut({ scope = "local" } = {}) {
    if (!["local", "global", "others"].includes(scope)) throw new SupabaseAuthClientError("Unsupported sign-out scope.");
    const session = readSession();
    try {
      if (session?.access_token) {
        await request("logout", {
          method: "POST",
          accessToken: session.access_token,
          query: `?scope=${encodeURIComponent(scope)}`,
        });
      }
    } finally {
      if (scope !== "others") clearSession();
    }
  }

  return {
    clearSession,
    getAccessToken,
    getSession,
    requestPasswordRecovery,
    resendSignupOtp,
    signInWithPassword,
    signOut,
    signUp,
    updatePassword,
    verifyOtp,
    verifyTokenHash,
  };
}

export { SESSION_KEY as SUPABASE_AUTH_SESSION_KEY };
