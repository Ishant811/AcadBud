import { ArrowRight } from "lucide-react";
import { AuthPasswordField } from "./AuthPasswordField.jsx";
import { AuthTextField } from "./AuthTextField.jsx";
import { TURNSTILE_REQUIRED } from "@/lib/auth/config.js";
import { TurnstileWidget } from "./TurnstileWidget.jsx";

/** Email/password entry for either registration or sign-in. */
export function EmailPasswordForm({
  mode,
  email,
  setEmail,
  password,
  setPassword,
  invitationToken,
  setInvitationToken,
  registrationMode,
  captchaToken,
  setCaptchaToken,
  busy,
  authConfigured,
  onSubmit,
  onForgotPassword,
  onResendVerification,
  onSwitchMode,
}) {
  const registering = mode === "register";
  return (
    <>
      <form className="auth-form auth-form-studia" onSubmit={onSubmit}>
        <AuthTextField
          label="Email address"
          name="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          placeholder="you@example.com"
          maxLength={254}
        />
        <AuthPasswordField
          label="Password"
          name="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete={registering ? "new-password" : "current-password"}
          placeholder={registering ? "At least 8 characters" : "Your password"}
          minLength={registering ? 8 : 1}
        />
        {registering ? (
          <>
            <AuthTextField
              label="Class invitation"
              name="invitation_token"
              value={invitationToken}
              onChange={(event) => setInvitationToken(event.target.value)}
              autoComplete="off"
              placeholder="Paste your invitation token"
              required={registrationMode !== "open"}
              minLength={registrationMode !== "open" ? 32 : undefined}
              maxLength={256}
              hint={registrationMode !== "open" ? "Required while beta registration is restricted." : "Optional for public registration."}
            />
            <TurnstileWidget action={registering ? "auth_signup" : "auth_login"} onToken={setCaptchaToken} />
            <p className="form-hint">
              The Supabase signup hook validates the invitation before creating the provider identity. AcadBud validates it again before granting app access.
            </p>
          </>
        ) : null}
        <button
          type="submit"
          className="btn btn-primary full-width auth-submit"
          disabled={busy || !authConfigured || (TURNSTILE_REQUIRED && !captchaToken)}
        >
          <span>{busy ? "Please wait…" : registering ? "Create account" : "Sign in"}</span>
          {!busy ? <ArrowRight size={17} aria-hidden="true" /> : null}
        </button>
      </form>
      {!registering ? (
        <>
          <p className="auth-switch">
            <button type="button" onClick={onForgotPassword}>Forgot password?</button>
          </p>
          <p className="auth-switch">
            <button type="button" onClick={onResendVerification}>Need another verification code?</button>
          </p>
        </>
      ) : null}
      <p className="auth-switch">
        {registering ? "Already have an account?" : "New to AcadBud?"}{" "}
        <button type="button" onClick={onSwitchMode}>
          {registering ? "Sign in" : "Create an account"}
        </button>
      </p>
    </>
  );
}
