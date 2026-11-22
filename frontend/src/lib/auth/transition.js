/** Select refresh behavior only. The backend verifies every token and identity. */
export function isSupabaseSessionToken(token, projectUrl) {
  if (typeof token !== "string" || !projectUrl || token.length > 8192) return false;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const encoded = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(encoded));
    return claims?.iss === `${projectUrl.replace(/\/+$/, "")}/auth/v1`;
  } catch {
    return false;
  }
}

/** Narrow, opt-in bridge for accounts not yet linked to the provider.
 * The legacy endpoint independently checks the password and rejects linked users.
 * Provider throttling, CAPTCHA, network and token-verification faults never fall back.
 */
export async function signInDuringUpgrade({ auth, legacySignIn, allowLegacy = false, email, password, captchaToken }) {
  try {
    const session = await auth.signInWithPassword({ email, password, captchaToken });
    return { provider: "supabase", session };
  } catch (error) {
    const eligible = error?.status === 400 &&
      ["invalid_credentials", "email_not_confirmed"].includes(error?.code);
    if (!allowLegacy || !eligible || typeof legacySignIn !== "function") throw error;
    try {
      await legacySignIn({ email, password });
    } catch (legacyError) {
      // Keep the provider's verification guidance if neither password route succeeds.
      if (legacyError?.status === 401) throw error;
      throw legacyError;
    }
    auth.clearSession();
    return { provider: "legacy" };
  }
}
