const PENDING_SIGNUP_JOURNEY_KEY = "acadbud_pending_signup_journey";
const PENDING_SIGNUP_JOURNEY_TTL_MS = 2 * 60 * 60 * 1000;

function getLocalStorage() {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Store only a non-sensitive UI marker; never store password, OTP, or tokens here. */
export function markSignupJourneyPending() {
  const storage = getLocalStorage();
  try {
    storage?.setItem(PENDING_SIGNUP_JOURNEY_KEY, JSON.stringify({ expiresAt: Date.now() + PENDING_SIGNUP_JOURNEY_TTL_MS }));
  } catch { /* onboarding can still continue */ }
}

export function hasPendingSignupJourney() {
  const storage = getLocalStorage();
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
  const storage = getLocalStorage();
  try { storage?.removeItem(PENDING_SIGNUP_JOURNEY_KEY); } catch { /* best effort */ }
}
