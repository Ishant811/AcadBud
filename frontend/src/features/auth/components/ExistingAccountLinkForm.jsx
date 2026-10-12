import { ArrowRight } from "lucide-react";
import { AuthPasswordField } from "./AuthPasswordField.jsx";

/** Transitional flow for linking an old AcadBud account after email verification. */
export function ExistingAccountLinkForm({
  previousPassword,
  setPreviousPassword,
  busy,
  hasSession,
  onSubmit,
}) {
  return (
    <form className="auth-form auth-form-studia" onSubmit={onSubmit}>
      <AuthPasswordField
        label="Previous AcadBud password"
        name="legacy_password"
        value={previousPassword}
        onChange={(event) => setPreviousPassword(event.target.value)}
        autoComplete="current-password"
        placeholder="Password used before the upgrade"
        minLength={1}
      />
      <button type="submit" className="btn btn-primary full-width auth-submit" disabled={busy || !hasSession}>
        {busy ? "Linking account…" : "Link and continue"}<ArrowRight size={17} aria-hidden="true" />
      </button>
    </form>
  );
}
