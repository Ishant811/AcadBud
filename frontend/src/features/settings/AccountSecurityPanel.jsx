import { createApiClient } from "@/lib/api/client.js";
import { createAccountApi } from "@/lib/api/account.js";
import { TurnstileWidget } from "@/features/auth/components/TurnstileWidget.jsx";
import { TURNSTILE_REQUIRED } from "@/lib/auth/config.js";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import {
  WorkspaceLoading,
  StatusNotice,
} from "@/components/ui/WorkspacePrimitives.jsx";
import { confirmAction } from "@/lib/confirmAction.js";
import { supabaseAuth } from "@/lib/auth/supabaseAuthInstance.js";

function timeLabel(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
    : "Not recorded";
}

export default function AccountSecurityPanel({ w }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["account-security", w.user?.id, w.sessionEpoch || 0],
    queryFn: w.accountApi?.security,
    enabled: Boolean(w.user?.id && w.accountApi?.security),
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  const [notice, setNotice] = useState(null);
  const [pending, setPending] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);
  if (query.isPending)
    return <WorkspaceLoading label="Loading your account security" compact />;
  if (query.error)
    return (
      <StatusNotice
        title="Security details unavailable"
        tone="error"
        action={
          <button
            type="button"
            className="fresh-action fresh-action-outline"
            onClick={() => query.refetch()}
          >
            Retry security details
          </button>
        }
      >
        {query.error.message}
      </StatusNotice>
    );
  const data = query.data;
  async function revoke(scope, session = null) {
    const current = scope === "all" || session?.current;
    const message = current
      ? "This will end your current AcadBud session. You will need to sign in again."
      : session
        ? `Revoke the ${session.device_label} session?`
        : "Other AcadBud sessions will lose access on their next request. This session stays signed in.";
    if (
      !(await confirmAction(message, {
        title: current ? "Sign out?" : "Revoke sessions?",
        confirmLabel: current ? "Sign out" : "Revoke access",
      }))
    )
      return;
    setPending(true);
    setNotice(null);
    try {
      if (session) await w.accountApi.revokeSession(session.id);
      else await w.accountApi.revokeSessions(scope);
      let providerNotice = "";
      if (data.provider === "supabase" && !session) {
        try {
          await supabaseAuth.signOut({
            scope: scope === "all" ? "global" : "others",
          });
        } catch {
          providerNotice =
            " AcadBud access was revoked, but provider sign-out could not be confirmed.";
        }
      }
      if (current) {
        await w.logout({ alreadyRevoked: true });
        return;
      }
      await query.refetch();
      setNotice({ message: `Session access revoked.${providerNotice}` });
    } catch (error) {
      setNotice({
        error: true,
        message:
          error.message || "Session access could not be revoked. Please retry.",
      });
    } finally {
      setPending(false);
    }
  }
  async function changePassword(event) {
    event.preventDefault();
    if (pending) return;
    if (newPassword !== confirmation) {
      setNotice({ error: true, message: "The new passwords do not match." });
      return;
    }
    if (currentPassword === newPassword) {
      setNotice({ error: true, message: "Choose a different new password." });
      return;
    }
    setPending(true);
    setNotice(null);
    try {
      if (data.provider === "supabase") {
        // Password grant proves knowledge of the current password. Bind its
        // new session to this exact AcadBud account before changing anything.
        const proof = await supabaseAuth.signInWithPassword({
          email: data.email,
          password: currentPassword,
          captchaToken,
        });
        const linked = await w.completeSupabaseAuth({ session: proof });
        if (String(linked.id) !== String(w.user.id)) {
          await w.logout();
          throw new Error(
            "The reauthenticated account did not match. Sign in again.",
          );
        }
        await supabaseAuth.updatePassword({
          password: newPassword,
          currentPassword,
          accessToken: proof.access_token,
        });
        try {
          const verifiedAccountApi = createAccountApi(
            createApiClient({ token: proof.access_token }),
          );
          await verifiedAccountApi.revokeSessions("others");
          try {
            await supabaseAuth.signOut({ scope: "others" });
          } catch {
            /* Application revocation is already enforced. */
          }
          setNotice({
            message:
              "Password changed. Other AcadBud sessions have been revoked. Supabase manages the provider password-change record.",
          });
        } catch {
          setNotice({
            error: true,
            message:
              "Your provider password changed, but other AcadBud sessions could not be revoked. Use the session controls below to retry; do not repeat the password change.",
          });
        }
      } else {
        const result = await w.accountApi.changePassword({
          current_password: currentPassword,
          new_password: newPassword,
        });
        w.replaceAccessToken(result.access_token);
        setNotice({
          message:
            "Password changed. This session was renewed and other AcadBud sessions were signed out.",
        });
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmation("");
      if (data.provider === "supabase")
        await queryClient.invalidateQueries({
          queryKey: ["account-security", w.user?.id],
        });
    } catch (error) {
      setNotice({
        error: true,
        message: error.message || "Your password could not be changed.",
      });
    } finally {
      setPending(false);
      setCaptchaToken("");
      setCaptchaReset((value) => value + 1);
    }
  }
  return (
    <div className="ab-security-panel">
      {notice && (
        <StatusNotice
          title={
            notice.error
              ? "Security action needs attention"
              : "Security updated"
          }
          tone={notice.error ? "error" : "success"}
          onDismiss={() => setNotice(null)}
        >
          {notice.message}
        </StatusNotice>
      )}
      <section className="fresh-surface">
        <div className="fresh-section-title">
          <div>
            <h3>Email & sign-in</h3>
            <p>Your actual verification and authentication status.</p>
          </div>
          <ShieldCheck size={19} />
        </div>
        <div className="ab-detail-rows">
          <div>
            <span>Email</span>
            <b>{data.email}</b>
          </div>
          <div>
            <span>Verification</span>
            <b>
              {data.email_verified
                ? "Verified through Supabase"
                : "Not verified by AcadBud"}
            </b>
          </div>
          <div>
            <span>Sign-in method</span>
            <b>
              {data.provider === "supabase"
                ? "Supabase email authentication"
                : "AcadBud password authentication"}
            </b>
          </div>
          {data.email_verified_at && (
            <div>
              <span>Verification recorded</span>
              <b>{timeLabel(data.email_verified_at)}</b>
            </div>
          )}
        </div>
        {!data.email_verified && (
          <p className="fresh-muted-note">
            Email verification is not enabled for this sign-in method. A
            signed-in legacy account does not prove ownership of its email
            address.
          </p>
        )}
      </section>
      <section className="fresh-surface">
        <div className="fresh-section-title">
          <div>
            <h3>Change password</h3>
            <p>
              Confirm your current password. Choose a new password of at least
              12 characters.
            </p>
          </div>
          <KeyRound size={19} />
        </div>
        {data.local_password_available || data.provider === "supabase" ? (
          <form onSubmit={changePassword}>
            <fieldset className="ab-settings-fields" disabled={pending}>
              <label className="fresh-field">
                <span>Current password</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  maxLength={128}
                  required
                />
              </label>
              <label className="fresh-field">
                <span>New password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  minLength={12}
                  maxLength={128}
                  required
                />
              </label>
              <label className="fresh-field">
                <span>Confirm new password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  minLength={12}
                  maxLength={128}
                  required
                />
              </label>
              <p className="fresh-muted-note">
                Use a unique password. Other AcadBud sessions are revoked after
                a successful change. Your provider may enforce additional
                password or reauthentication requirements.
              </p>
              {data.provider === "supabase" && (
                <TurnstileWidget
                  action="security_reauthentication"
                  onToken={setCaptchaToken}
                  resetKey={captchaReset}
                />
              )}
              <button
                className="fresh-action fresh-action-solid"
                type="submit"
                disabled={
                  pending ||
                  (data.provider === "supabase" &&
                    TURNSTILE_REQUIRED &&
                    !captchaToken)
                }
              >
                {pending ? (
                  <RefreshCw size={14} className="ab-busy-spin" />
                ) : (
                  <KeyRound size={14} />
                )}
                {pending ? "Updating security…" : "Change password"}
              </button>
            </fieldset>
          </form>
        ) : (
          <p className="fresh-muted-note">
            Password changes are unavailable for this account's current sign-in
            method.
          </p>
        )}
        {data.password_changed_at && (
          <p className="fresh-muted-note">
            Last AcadBud password change: {timeLabel(data.password_changed_at)}
          </p>
        )}
      </section>
      <section className="fresh-surface">
        <div className="fresh-section-title">
          <div>
            <h3>Signed-in sessions</h3>
            <p>
              Showing {data.sessions.length} of {data.session_count} active
              AcadBud sessions.
            </p>
          </div>
          <button
            className="fresh-action fresh-action-outline"
            type="button"
            disabled={pending || query.isFetching}
            onClick={() => query.refetch()}
            aria-label="Refresh sessions"
          >
            <RefreshCw size={14} />
          </button>
        </div>
        <p className="fresh-muted-note">
          Browser labels are approximate, not proof of a physical device.
          Revocation blocks AcadBud API access; a provider token can have a
          separate expiry.
        </p>
        <div className="ab-security-sessions">
          {data.sessions.map((session) => (
            <article key={session.id}>
              <div>
                <h4>
                  {session.device_label}{" "}
                  {session.current && (
                    <span className="fresh-tag">This session</span>
                  )}
                </h4>
                <p>Signed in {timeLabel(session.created_at)}</p>
                <small>
                  AcadBud access expires {timeLabel(session.expires_at)}
                </small>
              </div>
              <button
                className="fresh-action fresh-action-outline"
                type="button"
                disabled={pending}
                onClick={() => revoke("single", session)}
              >
                {session.current ? "Sign out" : "Revoke session"}
              </button>
            </article>
          ))}
        </div>
        <div className="fresh-form-actions">
          <button
            className="fresh-action fresh-action-outline"
            type="button"
            disabled={pending}
            onClick={() => revoke("others")}
          >
            <LogOut size={14} /> Sign out other sessions
          </button>
          <button
            className="fresh-action fresh-action-danger"
            type="button"
            disabled={pending}
            onClick={() => revoke("all")}
          >
            Sign out all sessions
          </button>
        </div>
      </section>
      {data.recent_activity.length > 0 && (
        <section className="fresh-surface">
          <h3>Recent account security activity</h3>
          <div className="ab-security-history">
            {data.recent_activity.map((event) => (
              <div key={event.id}>
                <span>
                  {{
                    "auth.session_started": "Session started",
                    "auth.sessions_revoked": "Session access revoked",
                    "auth.password_changed": "AcadBud password changed",
                  }[event.action] || "Security event"}
                </span>
                <time dateTime={event.created_at}>
                  {timeLabel(event.created_at)}
                </time>
              </div>
            ))}
          </div>
          <p className="fresh-muted-note">
            This is a short account activity list, not a complete provider
            security log. Raw tokens, passwords, IP addresses and user-agent
            strings are not shown or stored by this session tracker.
          </p>
        </section>
      )}
    </div>
  );
}
