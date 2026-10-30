const PENDING_SIGNUP_JOURNEY_KEY = "acadbud_pending_signup_journey";
const PENDING_SIGNUP_JOURNEY_TTL_MS = 2 * 60 * 60 * 1000;

/** Store only a non-sensitive UI marker; never store password, OTP, or tokens here. */
export function markSignupJourneyPending() {
  let storage = null;
  try { storage = typeof window !== "undefined" ? window.localStorage : null; } catch { return; }
  try { storage?.setItem(PENDING_SIGNUP_JOURNEY_KEY, JSON.stringify({ expiresAt: Date.now() + PENDING_SIGNUP_JOURNEY_TTL_MS })); } catch { /* onboarding can still continue */ }
}

export function hasPendingSignupJourney() {
  let storage = null;
  try { storage = typeof window !== "undefined" ? window.localStorage : null; } catch { return false; }
  try {
    const value = JSON.parse(storage?.getItem(PENDING_SIGNUP_JOURNEY_KEY) || "null");
    if (!value || Number(value.expiresAt) <= Date.now()) {
      storage?.removeItem(PENDING_SIGNUP_JOURNEY_KEY);
      return false;
    }
    return true;
  } catch { return false; }
}

export function clearSignupJourneyPending() {
  let storage = null;
  try { storage = typeof window !== "undefined" ? window.localStorage : null; } catch { return; }
  try { storage?.removeItem(PENDING_SIGNUP_JOURNEY_KEY); } catch { /* best effort */ }
}
