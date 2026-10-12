const SUPPORTED_TOKEN_HASH_TYPES = new Set(["email", "signup", "recovery"]);

/**
 * Returns true only for a callback the email-auth panel can validate.
 * Do not treat arbitrary query strings or access-token fragments as verified.
 */
export function hasSupabaseTokenHashCallback(search = "") {
  const params = new URLSearchParams(String(search || "").replace(/^\?/, ""));
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  return Boolean(tokenHash?.trim() && SUPPORTED_TOKEN_HASH_TYPES.has(type));
}
