const env = import.meta.env || {};

export const FRONTEND_AUTH_MODE = String(env.VITE_AUTH_MODE || "legacy")
  .trim()
  .toLowerCase();

if (!new Set(["legacy", "supabase"]).has(FRONTEND_AUTH_MODE)) {
  throw new Error("VITE_AUTH_MODE must be 'legacy' or 'supabase'.");
}

export const SUPABASE_AUTH_URL = String(env.VITE_SUPABASE_URL || "")
  .trim()
  .replace(/\/+$/, "");
export const SUPABASE_AUTH_PUBLISHABLE_KEY = String(
  env.VITE_SUPABASE_PUBLISHABLE_KEY || "",
).trim();
export const SUPABASE_AUTH_CONFIGURED = Boolean(
  SUPABASE_AUTH_URL && SUPABASE_AUTH_PUBLISHABLE_KEY,
);
export const AUTH_REDIRECT_URL = String(env.VITE_AUTH_REDIRECT_URL || "").trim();
// Enable only while the backend is hybrid and existing users are upgrading.
export const LEGACY_SIGN_IN_ENABLED = String(env.VITE_LEGACY_SIGN_IN_ENABLED || "false").trim().toLowerCase() === "true";

export function getAuthRedirectUrl() {
  if (AUTH_REDIRECT_URL) return AUTH_REDIRECT_URL;
  if (typeof window !== "undefined") return `${window.location.origin}/`;
  return "";
}

export const TURNSTILE_SITE_KEY = String(env.VITE_TURNSTILE_SITE_KEY || "").trim();
export const TURNSTILE_REQUIRED = String(env.VITE_TURNSTILE_REQUIRED || "false").trim().toLowerCase() === "true";
