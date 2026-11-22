import { completePasswordRecovery } from "@/lib/auth/passwordRecovery.js";
import { signInDuringUpgrade } from "@/lib/auth/transition.js";
import { LEGACY_SIGN_IN_ENABLED } from "@/lib/auth/config.js";
import { createApiClient } from "@/lib/api/client.js";
import { createAuthApi } from "@/lib/api/auth.js";
import { createAccountApi } from "@/lib/api/account.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, Mail, ShieldCheck } from "lucide-react";
import { AUTH_REDIRECT_URL, getAuthRedirectUrl, SUPABASE_AUTH_CONFIGURED, TURNSTILE_REQUIRED } from "@/lib/auth/config.js";
import { supabaseAuth } from "@/lib/auth/supabaseAuthInstance.js";
import { TurnstileWidget } from "@/features/auth/components/TurnstileWidget.jsx";
import { markSignupJourneyPending } from "@/lib/auth/signupJourney.js";

const PENDING_INVITATION_KEY = "acadbud_pending_invitation";
const PENDING_INVITATION_TTL_MS = 30 * 60 * 1000;

function readPendingInvitation() {
  try {
    const value = JSON.parse(sessionStorage.getItem(PENDING_INVITATION_KEY) || "null");
    if (!value?.token || Number(value.expiresAt) <= Date.now()) {
      sessionStorage.removeItem(PENDING_INVITATION_KEY);
      return "";
    }
    return String(value.token);
  } catch {
    return "";
  }
}

function savePendingInvitation(token) {
  try {
    if (!token) sessionStorage.removeItem(PENDING_INVITATION_KEY);
    else sessionStorage.setItem(PENDING_INVITATION_KEY, JSON.stringify({
      token: String(token).trim(),
      expiresAt: Date.now() + PENDING_INVITATION_TTL_MS,
    }));
  } catch {
    // The flow continues without cross-navigation invitation retention.
  }
}

function clearAuthCallbackQuery() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete("token_hash");
    url.searchParams.delete("type");
    window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // URL cleanup is cosmetic; token verification is still validated by Supabase.
  }
}

function authErrorMessage(error) {
  return error?.message || "Authentication failed. Please try again.";
}

/**
 * Email/password, verification OTP and password recovery UI.
 * Provider calls live in supabaseAuthClient; this component owns only view state.
 */
export default function SupabaseEmailAuthPanel({
  initialMode = "register",
  registrationMode = "invite_only",
  onBack,
  onRequestAccess,
  onProviderAuthenticated,
  onLegacySignIn,
  authConfigured = SUPABASE_AUTH_CONFIGURED,
}) {
  const [view, setView] = useState(initialMode);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signupPasswordConfirmation, setSignupPasswordConfirmation] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const [invitationToken, setInvitationToken] = useState(readPendingInvitation);
  const [legacyPassword, setLegacyPassword] = useState("");
  const [busy, setBusy] = useState(() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    return Boolean(params.get("token_hash") && params.get("type"));
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [signupFlowActive, setSignupFlowActive] = useState(false);
  const [verifiedSession, setVerifiedSession] = useState(null);
  const signupPasswordRef = useRef("");
  const handledUrlTokenRef = useRef(false);

  const finishProviderAuthentication = useCallback(async (session, proofPassword = "", tokenOverride) => {
    setVerifiedSession(session);
    if (proofPassword) signupPasswordRef.current = proofPassword;
    const activeInvitationToken = tokenOverride ?? invitationToken ?? readPendingInvitation();
    try {
      await onProviderAuthenticated({
        session,
        legacyPassword: proofPassword || undefined,
        invitationToken: activeInvitationToken || undefined,
      });
      savePendingInvitation("");
      signupPasswordRef.current = "";
      setLegacyPassword("");
      return true;
    } catch (authError) {
      const message = authErrorMessage(authError);
      if (/enter the password previously used|already uses this email|password previously used for acadbud/i.test(message)) {
        setView("link_existing");
        setSuccess("Your email is verified. To preserve your existing AcadBud data, confirm the password you used before the authentication upgrade.");
        setError("");
        signupPasswordRef.current = "";
      } else if (/invitation|registration is restricted|request beta access|profile has not been provisioned/i.test(message)) {
        setView("pending_access");
        setError(message);
        setSuccess("Your email is verified. Enter a valid invitation token for this email, or submit an access request for an administrator to review.");
      } else {
        // Keep credentials only in component memory so a transient backend or
        // configuration problem can be retried without asking for the password
        // again. They are never written to web storage or provider metadata.
        setView("retry_link");
        setError(message);
        setSuccess("Your email is verified. AcadBud could not finish linking the account yet.");
      }
      return false;
    }
  }, [invitationToken, onProviderAuthenticated]);

  useEffect(() => {
    if (handledUrlTokenRef.current || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const tokenHash = url.searchParams.get("token_hash");
    const type = url.searchParams.get("type");
    if (!tokenHash || !type) return;
    handledUrlTokenRef.current = true;
    clearAuthCallbackQuery();
    supabaseAuth.verifyTokenHash({ tokenHash, type })
      .then(async (session) => {
        setEmail(session.user?.email || "");
        setVerifiedSession(session);
        if (type === "recovery") {
          setView("reset_password");
          setSuccess("Email verified. Choose a new password to finish recovery.");
          return;
        }
        const linked = await finishProviderAuthentication(session, "");
        if (!linked) setEmail(session.user?.email || "");
      })
      .catch((authError) => setError(authErrorMessage(authError)))
      .finally(() => setBusy(false));
  }, [finishProviderAuthentication]);

  async function submitSignIn(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await signInDuringUpgrade({
        auth: supabaseAuth, legacySignIn: onLegacySignIn,
        allowLegacy: LEGACY_SIGN_IN_ENABLED, email, password,
        captchaToken: captchaToken || undefined,
      });
      setCaptchaToken("");
      if (result.provider === "supabase") await finishProviderAuthentication(result.session, password);
      setPassword("");
    } catch (authError) {
      setError(authErrorMessage(authError));
    } finally {
      setBusy(false);
    }
  }

  function openSignupVerification() {
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    setOtp("");
    setView("verify_signup");
    setError("");
    setSuccess("If this address has an unverified account, you can request another confirmation email below.");
  }

  async function submitSignUp(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const normalizedName = fullName.trim().replace(/\s+/g, " ");
      if (normalizedName.length < 2) throw new Error("Enter your full name (at least 2 characters).");
      if (normalizedName.length > 120) throw new Error("Your name must be 120 characters or fewer.");
      if (password !== signupPasswordConfirmation) throw new Error("The passwords do not match.");
      if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
      if (registrationMode !== "open" && !invitationToken.trim()) {
        throw new Error("An invitation token is required while beta registration is restricted.");
      }
      const normalizedEmail = email.trim().toLowerCase();
      const result = await supabaseAuth.signUp({
        email: normalizedEmail,
        password,
        fullName: normalizedName,
        redirectTo: AUTH_REDIRECT_URL || getAuthRedirectUrl(),
        invitationToken: invitationToken.trim() || undefined,
        captchaToken: captchaToken || undefined,
      });
      setCaptchaToken("");
      if (result.session) {
        // signUp rejects immediate sessions; never continue without explicit verification.
        throw new Error("Email confirmation is required. Check the Supabase Auth settings and try again.");
      }
      signupPasswordRef.current = password;
      setEmail(normalizedEmail);
      setFullName(normalizedName);
      savePendingInvitation(invitationToken.trim());
      setPassword("");
      setSignupPasswordConfirmation("");
      setSignupFlowActive(true);
      markSignupJourneyPending();
      setView("verify_signup");
      setSuccess("Check your inbox for the verification code. Enter it below to confirm your email.");
    } catch (authError) {
      setError(authErrorMessage(authError));
    } finally {
      setCaptchaToken("");
      setCaptchaResetKey((value) => value + 1);
      setBusy(false);
    }
  }

  async function submitOtp(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const type = view === "verify_recovery" ? "recovery" : "email";
      const session = await supabaseAuth.verifyOtp({ email, token: otp, type });
      setVerifiedSession(session);
      setOtp("");
      if (type === "recovery") {
        setView("reset_password");
        setSuccess("Email verified. Choose a new password to finish recovery.");
      } else {
        await finishProviderAuthentication(session, signupPasswordRef.current);
      }
    } catch (authError) {
      setError(authErrorMessage(authError));
    } finally {
      setBusy(false);
    }
  }

  async function resendOtp() {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await supabaseAuth.resendSignupOtp({
        email,
        redirectTo: AUTH_REDIRECT_URL || getAuthRedirectUrl(),
      });
      setSuccess("If this address has a pending signup, a new verification email has been sent.");
    } catch (authError) {
      if (authError?.code === "network_error" || authError?.code === "not_configured" || authError?.status >= 500) {
        setError(authErrorMessage(authError));
      } else {
        setSuccess("If this address has a pending signup, a new verification email has been sent.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function requestPasswordReset(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await supabaseAuth.requestPasswordRecovery({
        email,
        redirectTo: AUTH_REDIRECT_URL || getAuthRedirectUrl(),
        captchaToken: captchaToken || undefined,
      });
      setCaptchaToken("");
      setView("verify_recovery");
      setSuccess("If an account matches this address, you'll receive a recovery email. Enter its code here, or open its secure link.");
    } catch (authError) {
      if (authError?.status === 429 || authError?.code === "network_error" || authError?.code === "not_configured" || authError?.status >= 500) {
        setError(authErrorMessage(authError));
      } else {
        // Keep account-existence information private; display the same outcome.
        setView("verify_recovery");
        setSuccess("If an account matches this address, you'll receive a recovery email. Enter its code here, or open its secure link.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function submitNewPassword(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      if (password !== passwordConfirmation) throw new Error("The passwords do not match.");
      if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
      const recovery = await completePasswordRecovery({
        auth: supabaseAuth, password,
        bootstrap: (token) => createAuthApi(createApiClient({ token })).bootstrapSupabaseIdentity(token),
        revokeAll: (token) => createAccountApi(createApiClient({ token })).revokeSessions("all"),
      });
      setPassword("");
      setPasswordConfirmation("");
      setVerifiedSession(null);
      setView("login");
      setSuccess(recovery.applicationRevoked && recovery.providerRevoked
        ? "Your password has been updated and existing sessions were revoked. Sign in using your new password."
        : "Your password has been updated. Sign in with the new password and check Account security: sign-out of all existing sessions could not be fully confirmed.");
    } catch (authError) {
      setError(authErrorMessage(authError));
    } finally {
      setBusy(false);
    }
  }

  async function submitInvitationToken(event) {
    event.preventDefault();
    const token = invitationToken.trim();
    if (token.length < 32) {
      setError("Enter the invitation token you received from an AcadBud administrator.");
      return;
    }
    if (!verifiedSession) {
      setError("Your verified session has expired. Sign in again, then redeem the invitation.");
      setView("login");
      return;
    }
    savePendingInvitation(token);
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await finishProviderAuthentication(verifiedSession, signupPasswordRef.current, token);
    } finally {
      setBusy(false);
    }
  }

  async function retryProviderLink() {
    if (!verifiedSession) {
      setError("Your verified session has expired. Please sign in again.");
      setView("login");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await finishProviderAuthentication(verifiedSession, signupPasswordRef.current);
    } finally {
      setBusy(false);
    }
  }

  async function resendRecovery() {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await supabaseAuth.requestPasswordRecovery({
        email,
        redirectTo: AUTH_REDIRECT_URL || getAuthRedirectUrl(),
        captchaToken: captchaToken || undefined,
      });
      setCaptchaToken("");
      setSuccess("If an account matches this address, a recovery email will be sent.");
    } catch (authError) {
      if (
        authError?.status === 429 ||
        authError?.code === "network_error" ||
        authError?.code === "not_configured" ||
        authError?.status >= 500
      ) {
        setError(authErrorMessage(authError));
      } else {
        setSuccess("If an account matches this address, a recovery email will be sent.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function submitLegacyLink(event) {
    event.preventDefault();
    if (!verifiedSession) {
      setError("Your verified session has expired. Please sign in again.");
      setView("login");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await onProviderAuthenticated({
        session: verifiedSession,
        legacyPassword,
        invitationToken: invitationToken || readPendingInvitation() || undefined,
      });
      savePendingInvitation("");
      setLegacyPassword("");
    } catch (authError) {
      setError(authErrorMessage(authError));
    } finally {
      setBusy(false);
    }
  }

  const backToAccount = (nextView = "login") => {
    setView(nextView);
    setError("");
    setSuccess("");
    setOtp("");
  };

  const heading = {
    register: ["STEP 1 / 5 · YOUR ACCOUNT", "Make this space yours.", "Create your account. Your email must be verified before access is linked."],
    login: ["WELCOME BACK", "Pick up where you left off.", "Sign in to return to your study workspace."],
    verify_signup: [signupFlowActive ? "STEP 2 / 5 · VERIFY EMAIL" : "CHECK YOUR INBOX", "Verify your email.", `Enter the code sent to ${email || "your email address"}.`],
    forgot_password: ["ACCOUNT RECOVERY", "Reset your password.", "We'll send a recovery message if an account matches that address."],
    verify_recovery: ["ACCOUNT RECOVERY", "Check your email.", `Enter the recovery code sent to ${email || "your email address"}.`],
    reset_password: ["ACCOUNT RECOVERY", "Choose a new password.", "Use a strong password you haven't used elsewhere."],
    link_existing: ["PRESERVE YOUR DATA", "Link your existing account.", "Confirm the password you previously used with AcadBud."],
    retry_link: ["EMAIL VERIFIED", "Finish connecting your account.", "Your email is confirmed, but the account link needs another attempt."],
    pending_access: ["EMAIL VERIFIED", "One last step.", "AcadBud access requires a valid invitation while registration is restricted."],
  }[view] || ["ACADBUD", "Continue to AcadBud.", ""];
  const registering = view === "register";
  const busyLabel = busy ? "Please wait…" : "Continue";
  const field = (id, label, props = {}) => <label className="fresh-provider-field" htmlFor={id}><span>{label}</span><input id={id} {...props} /></label>;
  const signupProgressStep = view === "register" ? 1 : (view === "verify_signup" && signupFlowActive ? 2 : 0);

  return (
    <div className="fresh-provider-auth">
      {signupProgressStep > 0 && <div className="fresh-signup-progress" aria-label={`Signup step ${signupProgressStep} of 5`}>
        <div className="fresh-signup-progress-copy"><span>ACCOUNT SETUP</span><b>STEP {signupProgressStep} OF 5</b></div>
        <div className="fresh-signup-progress-track" aria-hidden="true">{[1, 2, 3, 4, 5].map((item) => <i key={item} className={item <= signupProgressStep ? "complete" : ""} />)}</div>
        <div className="fresh-signup-progress-labels"><span className={signupProgressStep === 1 ? "active" : signupProgressStep > 1 ? "complete" : ""}>Account</span><span className={signupProgressStep === 2 ? "active" : ""}>Verify</span><span>Course</span><span>Preferences</span><span>Review</span></div>
      </div>}
      <header className="fresh-provider-heading">
        <span className="fresh-overline">{heading[0]}</span>
        <h3>{heading[1]}</h3>
        <p>{heading[2]}</p>
      </header>
      {!authConfigured && <div className="fresh-provider-feedback is-error" role="alert">Supabase Auth is selected but not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then restart the frontend.</div>}
      {error && <div className="fresh-provider-feedback is-error" role="alert">{error}</div>}
      {success && <div className="fresh-provider-feedback is-success" role="status"><CheckCircle2 size={16} /><span>{success}</span></div>}

      {(view === "register" || view === "login") && <form className="fresh-provider-form" onSubmit={registering ? submitSignUp : submitSignIn}>
        {registering && field("fresh-provider-full-name", "Full name", { name: "full_name", value: fullName, onChange: (e) => setFullName(e.target.value), autoComplete: "name", placeholder: "Your full name", minLength: 2, maxLength: 120, required: true, disabled: busy })}
        {field("fresh-provider-email", "Email address", { name: "email", type: "email", value: email, onChange: (e) => setEmail(e.target.value), autoComplete: "email", placeholder: "you@example.com", maxLength: 254, required: true, disabled: busy })}
        <label className="fresh-provider-field" htmlFor="fresh-provider-password"><span>Password</span><div className="fresh-provider-password"><input id="fresh-provider-password" name="password" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={registering ? "new-password" : "current-password"} placeholder={registering ? "At least 8 characters" : "Your password"} minLength={registering ? 8 : 1} required disabled={busy} /><button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={15} /> : <Eye size={15} />}</button></div></label>
        {registering && <>
          <label className="fresh-provider-field" htmlFor="fresh-provider-password-confirm"><span>Confirm password</span><input id="fresh-provider-password-confirm" name="password_confirmation" type={showPassword ? "text" : "password"} value={signupPasswordConfirmation} onChange={(e) => setSignupPasswordConfirmation(e.target.value)} autoComplete="new-password" minLength={8} placeholder="Enter the same password again" required disabled={busy} /></label>
          <div className="fresh-provider-password-check" role="status" aria-live="polite">{signupPasswordConfirmation ? (password === signupPasswordConfirmation ? <><CheckCircle2 size={14} /> Passwords match</> : "Passwords don't match yet") : "Use at least 8 characters and confirm your password."}</div>
          {field("fresh-provider-invitation", `Invitation token${registrationMode !== "open" ? " (required)" : " (optional)"}`, { name: "invitation_token", value: invitationToken, onChange: (e) => setInvitationToken(e.target.value), autoComplete: "off", placeholder: "Paste your invitation token", required: registrationMode !== "open", minLength: registrationMode !== "open" ? 32 : undefined, maxLength: 256, disabled: busy })}
          <TurnstileWidget action="auth_signup" onToken={setCaptchaToken} resetKey={captchaResetKey} />
          <p className="fresh-provider-helper">Your invitation is validated by AcadBud before access is linked. Your name is used for your profile, never for permissions.</p>
        </>}
        {!registering && <TurnstileWidget action="auth_login" onToken={setCaptchaToken} />}
        <button className="fresh-provider-primary" type="submit" disabled={busy || !authConfigured || (registering && registrationMode !== "open" && invitationToken.trim().length < 32) || (TURNSTILE_REQUIRED && !captchaToken)}>{busy ? <span className="fresh-provider-spinner" /> : <ArrowRight size={16} />}<span>{busy ? "Please wait…" : registering ? "Create account" : "Sign in"}</span></button>
        {!registering && <div className="fresh-provider-inline-links"><button type="button" onClick={() => backToAccount("forgot_password")}>Forgot password?</button><button type="button" onClick={openSignupVerification}>Need a new verification code?</button></div>}
        <p className="fresh-provider-switch">{registering ? "Already have an account?" : "New to AcadBud?"} <button type="button" onClick={() => backToAccount(registering ? "login" : "register")}>{registering ? "Sign in" : "Create an account"}</button></p>
      </form>}

      {(view === "verify_signup" || view === "verify_recovery") && <form className="fresh-provider-form" onSubmit={submitOtp}>
        {view === "verify_signup" && signupFlowActive && <div className="fresh-provider-note"><Mail size={16} /><span>We sent a verification message to <b>{email}</b>. Your password isn't stored in this browser to preserve progress.</span></div>}
        {field("fresh-provider-otp", "Verification code", { name: "otp", inputMode: "numeric", autoComplete: "one-time-code", value: otp, onChange: (e) => setOtp(e.target.value), placeholder: "Enter the code from your email", minLength: 6, maxLength: 8, required: true, disabled: busy })}
        <button className="fresh-provider-primary" type="submit" disabled={busy || !authConfigured || otp.trim().length < 6}>{busy ? <span className="fresh-provider-spinner" /> : <ShieldCheck size={16} />}<span>{busyLabel}</span></button>
        <button className="fresh-provider-secondary" type="button" onClick={view === "verify_signup" ? resendOtp : resendRecovery} disabled={busy}><Mail size={15} /> Send another code</button>
        {view === "verify_signup" && signupFlowActive && <button className="fresh-provider-back" type="button" onClick={() => { setView("register"); setError(""); setSuccess(""); setOtp(""); }}> <ArrowLeft size={15} /> Back to account details</button>}
      </form>}

      {view === "forgot_password" && <form className="fresh-provider-form" onSubmit={requestPasswordReset}>
        {field("fresh-recovery-email", "Email address", { type: "email", value: email, onChange: (e) => setEmail(e.target.value), autoComplete: "email", placeholder: "you@example.com", required: true, disabled: busy })}
        <TurnstileWidget action="auth_recovery" onToken={setCaptchaToken} />
        <button className="fresh-provider-primary" type="submit" disabled={busy || !authConfigured || (TURNSTILE_REQUIRED && !captchaToken)}>{busy ? <span className="fresh-provider-spinner" /> : <ArrowRight size={16} />}<span>{busy ? "Sending…" : "Send recovery email"}</span></button>
      </form>}

      {view === "reset_password" && <form className="fresh-provider-form" onSubmit={submitNewPassword}>
        {field("fresh-reset-password", "New password", { type: showPassword ? "text" : "password", value: password, onChange: (e) => setPassword(e.target.value), autoComplete: "new-password", minLength: 8, required: true, disabled: busy })}
        {field("fresh-reset-confirm", "Confirm new password", { type: showPassword ? "text" : "password", value: passwordConfirmation, onChange: (e) => setPasswordConfirmation(e.target.value), autoComplete: "new-password", minLength: 8, required: true, disabled: busy })}
        <button className="fresh-provider-inline-toggle" type="button" onClick={() => setShowPassword((v) => !v)}>{showPassword ? <EyeOff size={14} /> : <Eye size={14} />}{showPassword ? "Hide passwords" : "Show passwords"}</button>
        <button className="fresh-provider-primary" type="submit" disabled={busy || !authConfigured}>{busy ? <span className="fresh-provider-spinner" /> : <KeyRound size={16} />}<span>{busy ? "Updating…" : "Update password"}</span></button>
      </form>}

      {view === "link_existing" && <form className="fresh-provider-form" onSubmit={submitLegacyLink}>
        {field("fresh-legacy-password", "Previous AcadBud password", { type: "password", value: legacyPassword, onChange: (e) => setLegacyPassword(e.target.value), autoComplete: "current-password", required: true, disabled: busy })}
        <button className="fresh-provider-primary" type="submit" disabled={busy || !verifiedSession}>{busy ? <span className="fresh-provider-spinner" /> : <ShieldCheck size={16} />}<span>{busy ? "Connecting…" : "Link existing account"}</span></button>
      </form>}

      {view === "retry_link" && <div className="fresh-provider-form"><div className="fresh-provider-note"><ShieldCheck size={17} /><span>Keep this mode private until the provider and AcadBud API are configured for the same Supabase project.</span></div><button className="fresh-provider-primary" type="button" onClick={retryProviderLink} disabled={busy || !verifiedSession}>{busy ? <span className="fresh-provider-spinner" /> : <ArrowRight size={16} />}<span>{busy ? "Retrying…" : "Retry account connection"}</span></button></div>}

      {view === "pending_access" && <form className="fresh-provider-form" onSubmit={submitInvitationToken}>
        {field("fresh-access-invitation", "Invitation token", { value: invitationToken, onChange: (e) => setInvitationToken(e.target.value), autoComplete: "off", minLength: 32, maxLength: 256, placeholder: "Paste your invitation token", required: true, disabled: busy })}
        <button className="fresh-provider-primary" type="submit" disabled={busy || !verifiedSession || invitationToken.trim().length < 32}>{busy ? <span className="fresh-provider-spinner" /> : <ArrowRight size={16} />}<span>{busy ? "Checking…" : "Redeem invitation"}</span></button>
        <div className="fresh-provider-inline-links"><button type="button" onClick={() => backToAccount("login")}>Back to sign in</button><button type="button" onClick={onRequestAccess || onBack}>Request access</button></div>
      </form>}
      {!(view === "register" || view === "login" || view === "pending_access") && <button className="fresh-provider-back fresh-provider-bottom-back" type="button" onClick={() => backToAccount("login")}><ArrowLeft size={15} /> Back to sign in</button>}
    </div>
  );
}
