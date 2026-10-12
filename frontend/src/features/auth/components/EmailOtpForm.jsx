import { MailCheck, RefreshCw } from "lucide-react";
import { AuthTextField } from "./AuthTextField.jsx";
import { TurnstileWidget } from "./TurnstileWidget.jsx";
import { TURNSTILE_REQUIRED } from "@/lib/auth/config.js";

/** OTP input shared by signup confirmation and password recovery. */
export function EmailOtpForm({
  view,
  otp,
  setOtp,
  busy,
  authConfigured,
  onSubmit,
  onResend,
  captchaToken,
  setCaptchaToken,
}) {
  const recovery = view === "verify_recovery";
  return (
    <form className="auth-form auth-form-studia" onSubmit={onSubmit}>
      <AuthTextField
        label={recovery ? "Recovery code" : "Email verification code"}
        name="otp"
        type="text"
        value={otp}
        onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 8))}
        autoComplete="one-time-code"
        placeholder="6-digit code"
        minLength={6}
        maxLength={8}
        inputMode="numeric"
        pattern="[0-9]{6,8}"
      />
      <button type="submit" className="btn btn-primary full-width auth-submit" disabled={busy || !authConfigured}>
        {busy ? "Checking code…" : "Verify code"}<MailCheck size={17} aria-hidden="true" />
      </button>
      {recovery ? <TurnstileWidget action="auth_recovery" onToken={setCaptchaToken} /> : null}
      <button type="button" className="btn btn-quiet full-width" onClick={onResend} disabled={busy || (recovery && TURNSTILE_REQUIRED && !captchaToken)}>
        <RefreshCw size={15} aria-hidden="true" /> {recovery ? "Send recovery email again" : "Resend verification email"}
      </button>
    </form>
  );
}
