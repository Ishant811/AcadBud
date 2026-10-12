import { ArrowRight } from "lucide-react";
import { AuthPasswordField } from "./AuthPasswordField.jsx";
import { AuthTextField } from "./AuthTextField.jsx";
import { TURNSTILE_REQUIRED } from "@/lib/auth/config.js";
import { TurnstileWidget } from "./TurnstileWidget.jsx";

/** Forms for requesting a recovery message and setting the new password. */
export function PasswordRecoveryForm({
  view,
  email,
  setEmail,
  password,
  setPassword,
  passwordConfirmation,
  setPasswordConfirmation,
  busy,
  authConfigured,
  captchaToken,
  setCaptchaToken,
  onSubmit,
}) {
  if (view === "forgot_password") {
    return (
      <form className="auth-form auth-form-studia" onSubmit={onSubmit}>
        <AuthTextField label="Email address" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" maxLength={254} />
        <TurnstileWidget action="auth_recovery" onToken={setCaptchaToken} />
        <button type="submit" className="btn btn-primary full-width auth-submit" disabled={busy || !authConfigured || (TURNSTILE_REQUIRED && !captchaToken)}>
          {busy ? "Sending…" : "Send recovery email"}<ArrowRight size={17} aria-hidden="true" />
        </button>
      </form>
    );
  }

  return (
    <form className="auth-form auth-form-studia" onSubmit={onSubmit}>
      <AuthPasswordField label="New password" name="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" placeholder="At least 8 characters" minLength={8} />
      <AuthPasswordField label="Confirm new password" name="password_confirmation" value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(event.target.value)} autoComplete="new-password" placeholder="Enter it again" minLength={8} />
      <button type="submit" className="btn btn-primary full-width auth-submit" disabled={busy || !authConfigured}>
        {busy ? "Updating password…" : "Update password"}<ArrowRight size={17} aria-hidden="true" />
      </button>
    </form>
  );
}
