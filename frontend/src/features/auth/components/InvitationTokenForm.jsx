import { ArrowRight } from "lucide-react";
import { AuthTextField } from "./AuthTextField.jsx";

/** Reusable invitation retry form for verified identities awaiting app access. */
export function InvitationTokenForm({ token, setToken, busy, onSubmit }) {
  return (
    <form className="auth-form auth-form-studia" onSubmit={onSubmit}>
      <AuthTextField
        label="Invitation token"
        name="invitation_token"
        value={token}
        onChange={(event) => setToken(event.target.value)}
        autoComplete="off"
        placeholder="Paste the token from your invitation"
        minLength={32}
        maxLength={256}
        hint="The token must belong to the same email address you just verified."
      />
      <button
        type="submit"
        className="btn btn-primary full-width auth-submit"
        disabled={busy || token.trim().length < 32}
      >
        {busy ? "Finishing setup…" : "Redeem invitation and continue"}
        <ArrowRight size={17} aria-hidden="true" />
      </button>
    </form>
  );
}
