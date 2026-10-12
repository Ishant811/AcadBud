import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { AUTH_REDIRECT_URL, getAuthRedirectUrl, SUPABASE_AUTH_CONFIGURED } from "@/lib/auth/config.js";
import { supabaseAuth } from "@/lib/auth/supabaseAuthInstance.js";
import { AuthFeedback } from "./components/AuthFeedback.jsx";
import { EmailPasswordForm } from "./components/EmailPasswordForm.jsx";
import { EmailOtpForm } from "./components/EmailOtpForm.jsx";
import { PasswordRecoveryForm } from "./components/PasswordRecoveryForm.jsx";
import { ExistingAccountLinkForm } from "./components/ExistingAccountLinkForm.jsx";
import { InvitationTokenForm } from "./components/InvitationTokenForm.jsx";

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
export function SupabaseEmailAuthPanel({
  initialMode = "register",
  registrationMode = "invite_only",
  onBack,
  onRequestAccess,
  onProviderAuthenticated,
  authConfigured = SUPABASE_AUTH_CONFIGURED,
}) {
  const [view, setView] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [otp, setOtp] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [invitationToken, setInvitationToken] = useState(readPendingInvitation);
  const [legacyPassword, setLegacyPassword] = useState("");
  const [busy, setBusy] = useState(() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    return Boolean(params.get("token_hash") && params.get("type"));
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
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
      const session = await supabaseAuth.signInWithPassword({ email, password, captchaToken: captchaToken || undefined });
      setCaptchaToken("");
      await finishProviderAuthentication(session, password);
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
      if (registrationMode !== "open" && !invitationToken.trim()) {
        throw new Error("An invitation token is required while beta registration is restricted.");
      }
      const normalizedEmail = email.trim().toLowerCase();
      const result = await supabaseAuth.signUp({
        email: normalizedEmail,
        password,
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
      savePendingInvitation(invitationToken.trim());
      setPassword("");
      setView("verify_signup");
      setSuccess("Check your inbox for the verification code. Enter it below to confirm your email.");
    } catch (authError) {
      setError(authErrorMessage(authError));
    } finally {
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
      await supabaseAuth.updatePassword({ password });
      try { await supabaseAuth.signOut({ scope: "local" }); } catch { supabaseAuth.clearSession(); }
      setPassword("");
      setPasswordConfirmation("");
      setVerifiedSession(null);
      setView("login");
      setSuccess("Your password has been updated. Sign in using your new password.");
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
    register: ["STEP 1 · YOUR ACCOUNT", "Let's make this yours.", "Create your AcadBud account. We'll verify your email before granting access."],
    login: ["WELCOME BACK", "Pick up where you left off.", "Sign in to return to your study space."],
    verify_signup: ["CHECK YOUR INBOX", "Verify your email.", `Enter the code sent to ${email || "your email address"}.`],
    forgot_password: ["ACCOUNT RECOVERY", "Reset your password.", "We'll send a recovery message if an account matches that address."],
    verify_recovery: ["ACCOUNT RECOVERY", "Check your email.", `Enter the recovery code sent to ${email || "your email address"}.`],
    reset_password: ["ACCOUNT RECOVERY", "Choose a new password.", "Use a strong password you haven't used elsewhere."],
    link_existing: ["PRESERVE YOUR ACADBUD DATA", "Link your existing account.", "Confirm the password you used for AcadBud before the authentication upgrade."],
    retry_link: ["EMAIL VERIFIED", "Finish connecting your account.", "Your email is confirmed. Retry the connection once the backend is configured for Supabase authentication."],
    pending_access: ["EMAIL VERIFIED", "One last step.", "Your email is confirmed. AcadBud access requires a valid invitation while registration is restricted."],
  }[view] || ["ACADBud", "Continue to AcadBud.", ""];

  return (
    <div className="onboarding-account supabase-auth-panel">
      <button className="onboarding-back" type="button" onClick={onBack} aria-label="Back to welcome">
        <ArrowLeft size={17} aria-hidden="true" /> Back
      </button>
      <div className="auth-form-heading">
        <span className="auth-kicker">{heading[0]}</span>
        <h2>{heading[1]}</h2>
        <p className="muted">{heading[2]}</p>
      </div>

      {!authConfigured ? (
        <AuthFeedback error="Supabase Auth is selected but not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then restart the frontend." />
      ) : null}
      <AuthFeedback error={error} success={success} />

      {view === "register" || view === "login" ? (
        <EmailPasswordForm
          mode={view}
          email={email}
          setEmail={setEmail}
          password={password}
          setPassword={setPassword}
          invitationToken={invitationToken}
          setInvitationToken={setInvitationToken}
          captchaToken={captchaToken}
          setCaptchaToken={setCaptchaToken}
          registrationMode={registrationMode}
          busy={busy}
          authConfigured={authConfigured}
          onSubmit={view === "register" ? submitSignUp : submitSignIn}
          onForgotPassword={() => backToAccount("forgot_password")}
          onResendVerification={openSignupVerification}
          onSwitchMode={() => backToAccount(view === "login" ? "register" : "login")}
        />
      ) : null}

      {view === "verify_signup" || view === "verify_recovery" ? (
        <EmailOtpForm
          view={view}
          otp={otp}
          setOtp={setOtp}
          busy={busy}
          authConfigured={authConfigured}
          onSubmit={submitOtp}
          onResend={view === "verify_signup" ? resendOtp : resendRecovery}
          captchaToken={captchaToken}
          setCaptchaToken={setCaptchaToken}
        />
      ) : null}

      {view === "forgot_password" || view === "reset_password" ? (
        <PasswordRecoveryForm
          view={view}
          email={email}
          setEmail={setEmail}
          password={password}
          setPassword={setPassword}
          passwordConfirmation={passwordConfirmation}
          setPasswordConfirmation={setPasswordConfirmation}
          busy={busy}
          authConfigured={authConfigured}
          captchaToken={captchaToken}
          setCaptchaToken={setCaptchaToken}
          onSubmit={view === "forgot_password" ? requestPasswordReset : submitNewPassword}
        />
      ) : null}

      {view === "link_existing" ? (
        <ExistingAccountLinkForm
          previousPassword={legacyPassword}
          setPreviousPassword={setLegacyPassword}
          busy={busy}
          hasSession={Boolean(verifiedSession)}
          onSubmit={submitLegacyLink}
        />
      ) : null}

      {view === "retry_link" ? (
        <div className="auth-form auth-form-studia">
          <button type="button" className="btn btn-primary full-width" onClick={retryProviderLink} disabled={busy || !verifiedSession}>
            {busy ? "Retrying…" : "Retry account connection"}<ArrowRight size={17} aria-hidden="true" />
          </button>
          <p className="form-hint">The authentication service and AcadBud API must use the same Supabase project. Keep this mode disabled for public users until all rollout steps are complete.</p>
        </div>
      ) : null}

      {view === "pending_access" ? (
        <>
          <InvitationTokenForm
            token={invitationToken}
            setToken={setInvitationToken}
            busy={busy}
            onSubmit={submitInvitationToken}
          />
          <p className="auth-switch">
            <button type="button" onClick={() => backToAccount("login")}>Back to sign in</button>
            <span aria-hidden="true"> · </span>
            <button type="button" onClick={onRequestAccess || onBack}>Request access</button>
          </p>
        </>
      ) : null}

      {!(view === "register" || view === "login") && view !== "pending_access" ? (
        <p className="auth-switch"><button type="button" onClick={() => backToAccount("login")}>Back to sign in</button></p>
      ) : null}
    </div>
  );
}
